import { z } from 'zod';
import { BENEFITS, SCHEDULES, WORK_FORMATS } from '../../shared/jobMatching.mjs';
import { getDb } from '../config/db.js';
import { enforceFeedbackDeadlines } from '../services/feedbackService.js';
import { HttpError, nowSeconds, parseId } from '../utils/http.js';

function publicJob(job) {
  let benefits = [];
  try { benefits = JSON.parse(job.benefits || '[]'); } catch {}
  return { ...job, benefits: Array.isArray(benefits) ? benefits.filter((key) => Object.hasOwn(BENEFITS, key)) : [] };
}

export async function listJobs(req, res) {
  await enforceFeedbackDeadlines();
  const jobs = await getDb().all(`
    SELECT j.id, j.title, j.description, j.salary_min, j.created_at,
           j.location_label, j.latitude, j.longitude, j.schedule, j.work_format, j.benefits,
           u.name AS employer_name, u.feedback_score
    FROM jobs j JOIN users u ON u.id = j.employer_id
    WHERE j.status = 'published' AND (j.hidden_until IS NULL OR j.hidden_until <= ?)
    ORDER BY j.created_at DESC, j.id DESC
  `, [nowSeconds()]);
  res.json(jobs.map(publicJob));
}

export async function createJob(req, res) {
  const data = z.object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(20).max(10000),
    salary_min: z.number().int().min(0).max(10000000),
    location_label: z.string().trim().max(200).default(''),
    latitude: z.number().min(-90).max(90).nullable().default(null),
    longitude: z.number().min(-180).max(180).nullable().default(null),
    schedule: z.enum(Object.keys(SCHEDULES)).default('unspecified'),
    work_format: z.enum(Object.keys(WORK_FORMATS)).default('unspecified'),
    benefits: z.array(z.enum(Object.keys(BENEFITS))).max(Object.keys(BENEFITS).length)
      .refine((items) => new Set(items).size === items.length, 'Условия не должны повторяться').default([]),
  }).strict().superRefine((data, context) => {
    if ((data.latitude === null) !== (data.longitude === null)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['latitude'], message: 'Укажите обе координаты места работы' });
    }
  }).parse(req.body);
  // Автора задаёт сервер, статус pending установлен по умолчанию в БД.
  const result = await getDb().run(`
    INSERT INTO jobs (employer_id, title, description, salary_min, location_label, latitude, longitude, schedule, work_format, benefits)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `, [req.user.id, data.title, data.description, data.salary_min, data.location_label, data.latitude, data.longitude,
    data.schedule, data.work_format, JSON.stringify(data.benefits)]);
  res.status(201).json(publicJob(await getDb().get('SELECT * FROM jobs WHERE id = ?', [result.lastID])));
}

export async function myJobs(req, res) {
  await enforceFeedbackDeadlines();
  res.json((await getDb().all('SELECT * FROM jobs WHERE employer_id = ? ORDER BY id DESC', [req.user.id])).map(publicJob));
}

export async function moderationQueue(req, res) {
  res.json((await getDb().all(`
    SELECT j.*, u.name AS employer_name FROM jobs j JOIN users u ON u.id = j.employer_id
    WHERE j.status IN ('pending', 'published') ORDER BY j.id DESC LIMIT 100
  `)).map(publicJob));
}

export async function moderateJob(req, res) {
  const id = parseId(req.params.id);
  const data = z.object({
    status: z.enum(['published', 'rejected', 'blocked']),
    note: z.string().trim().min(3).max(1000),
  }).strict().parse(req.body);
  const result = await getDb().run(`
    UPDATE jobs SET status = ?, moderation_note = ?, moderated_by = ?
    WHERE id = ? AND (status = 'pending' OR (status = 'published' AND ? = 'blocked'))
  `, [data.status, data.note, req.user.id, id, data.status]);
  if (!result.changes) throw new HttpError(409, 'Вакансия отсутствует или переход статуса недоступен');
  res.json(publicJob(await getDb().get('SELECT * FROM jobs WHERE id = ?', [id])));
}
