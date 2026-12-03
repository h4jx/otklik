import { z } from 'zod';
import { getDb, transaction } from '../config/db.js';
import { enforceFeedbackDeadlines, FEEDBACK_SECONDS } from '../services/feedbackService.js';
import { HttpError, nowSeconds, parseId } from '../utils/http.js';

async function ownedApplication(db, applicationId, employerId) {
  const application = await db.get(`
    SELECT a.* FROM applications a JOIN jobs j ON j.id = a.job_id
    WHERE a.id = ? AND j.employer_id = ?
  `, [applicationId, employerId]);
  if (!application) throw new HttpError(404, 'Отклик не найден');
  return application;
}

export async function apply(req, res) {
  const data = z.object({ job_id: z.number().int().positive(), cover_letter: z.string().trim().max(3000).default('') })
    .strict().parse(req.body);
  await enforceFeedbackDeadlines();
  const application = await transaction(async (db) => {
    const job = await db.get(`SELECT id FROM jobs WHERE id = ? AND status = 'published'
      AND (hidden_until IS NULL OR hidden_until <= ?)`, [data.job_id, nowSeconds()]);
    if (!job) throw new HttpError(404, 'Вакансия недоступна');
    const resume = await db.get('SELECT id FROM resumes WHERE user_id = ?', [req.user.id]);
    if (!resume) throw new HttpError(400, 'Сначала создайте резюме');
    const result = await db.run(`
      INSERT INTO applications (job_id, applicant_id, resume_id, cover_letter) VALUES (?, ?, ?, ?)
    `, [job.id, req.user.id, resume.id, data.cover_letter]);
    return db.get('SELECT * FROM applications WHERE id = ?', [result.lastID]);
  });
  res.status(201).json(application);
}

export async function myApplications(req, res) {
  await enforceFeedbackDeadlines();
  res.json(await getDb().all(`
    SELECT a.*, j.title, cr.id AS contact_request_id, cr.status AS contact_status,
      p.id IS NOT NULL AS feedback_breached
    FROM applications a JOIN jobs j ON j.id = a.job_id
    LEFT JOIN contact_requests cr ON cr.application_id = a.id
    LEFT JOIN feedback_penalties p ON p.application_id = a.id
    WHERE a.applicant_id = ? ORDER BY a.id DESC
  `, [req.user.id]));
}

export async function employerApplications(req, res) {
  await enforceFeedbackDeadlines();
  // Список не раскрывает личные данные и не запускает таймер открытия.
  res.json(await getDb().all(`
    SELECT a.id, a.job_id, a.status, a.opened_at, a.feedback_deadline,
      j.title, r.headline, p.id IS NOT NULL AS feedback_breached
    FROM applications a JOIN jobs j ON j.id = a.job_id JOIN resumes r ON r.id = a.resume_id
    LEFT JOIN feedback_penalties p ON p.application_id = a.id
    WHERE j.employer_id = ? ORDER BY a.id DESC
  `, [req.user.id]));
}

async function applicationView(db, id, employerId) {
  const row = await db.get(`
    SELECT a.id, a.status, a.opened_at, a.feedback_deadline, a.cover_letter,
      r.headline, r.skills, r.cases_text, r.incognito, r.experience, r.phone,
      u.name, u.email, cr.status AS contact_status
    FROM applications a JOIN jobs j ON j.id = a.job_id JOIN resumes r ON r.id = a.resume_id
    JOIN users u ON u.id = a.applicant_id LEFT JOIN contact_requests cr ON cr.application_id = a.id
    WHERE a.id = ? AND j.employer_id = ?
  `, [id, employerId]);
  if (!row) throw new HttpError(404, 'Отклик не найден');
  const disclosed = !row.incognito || row.contact_status === 'approved';
  // Скрытые данные исключаем из JSON: спрятать их через CSS недостаточно.
  return {
    id: row.id, status: row.status, opened_at: row.opened_at, feedback_deadline: row.feedback_deadline,
    headline: row.headline, skills: row.skills, cases_text: row.cases_text,
    incognito: Boolean(row.incognito), contact_status: row.contact_status,
    identity: disclosed ? { name: row.name, email: row.email, phone: row.phone } : null,
    experience: disclosed ? row.experience : 'Названия компаний скрыты',
    cover_letter: disclosed ? row.cover_letter : null,
  };
}

export async function getApplication(req, res) {
  const view = await applicationView(getDb(), parseId(req.params.id), req.user.id);
  if (view.opened_at === null) throw new HttpError(409, 'Сначала откройте отклик');
  res.set('Cache-Control', 'no-store').json(view);
}

export async function openApplication(req, res) {
  const id = parseId(req.params.id);
  await enforceFeedbackDeadlines();
  const view = await transaction(async (db) => {
    await ownedApplication(db, id, req.user.id);
    const now = nowSeconds();
    // Повторное открытие не продлевает срок ответа.
    await db.run(`UPDATE applications SET opened_at = ?, feedback_deadline = ?
      WHERE id = ? AND opened_at IS NULL AND status = 'pending'`, [now, now + FEEDBACK_SECONDS, id]);
    return applicationView(db, id, req.user.id);
  });
  res.json(view);
}

export async function decideApplication(req, res) {
  const id = parseId(req.params.id);
  const { status } = z.object({ status: z.enum(['accepted', 'rejected']) }).strict().parse(req.body);
  await transaction(async (db) => {
    const application = await ownedApplication(db, id, req.user.id);
    if (!application.opened_at) throw new HttpError(409, 'Сначала откройте отклик');
    if (application.status !== 'pending') throw new HttpError(409, 'Решение уже принято');
    await db.run('UPDATE applications SET status = ?, decided_at = ? WHERE id = ?', [status, nowSeconds(), id]);
  });
  await enforceFeedbackDeadlines();
  res.json({ id, status });
}

export async function requestContacts(req, res) {
  const id = parseId(req.params.id);
  await transaction(async (db) => {
    const application = await ownedApplication(db, id, req.user.id);
    if (!application.opened_at) throw new HttpError(409, 'Сначала откройте отклик');
    await db.run('INSERT INTO contact_requests (application_id) VALUES (?)', [id]);
  });
  res.status(201).json({ message: 'Запрос отправлен кандидату' });
}

export async function decideContacts(req, res) {
  const id = parseId(req.params.id);
  const { status } = z.object({ status: z.enum(['approved', 'rejected']) }).strict().parse(req.body);
  const result = await getDb().run(`
    UPDATE contact_requests SET status = ?, decided_at = ?
    WHERE id = ? AND status = 'pending' AND application_id IN
      (SELECT id FROM applications WHERE applicant_id = ?)
  `, [status, nowSeconds(), id, req.user.id]);
  if (!result.changes) throw new HttpError(404, 'Активный запрос не найден');
  res.json({ id, status });
}
