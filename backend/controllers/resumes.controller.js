import { z } from 'zod';
import { getDb } from '../config/db.js';

export async function getResume(req, res) {
  const resume = await getDb().get('SELECT * FROM resumes WHERE user_id = ?', [req.user.id]);
  res.json(resume ? { ...resume, incognito: Boolean(resume.incognito) } : null);
}

export async function saveResume(req, res) {
  const data = z.object({
    headline: z.string().trim().min(3).max(120),
    skills: z.string().trim().min(2).max(1000),
    cases_text: z.string().trim().max(5000),
    experience: z.string().trim().max(5000),
    phone: z.string().trim().max(50),
    incognito: z.boolean(),
  }).strict().parse(req.body);
  await getDb().run(`
    INSERT INTO resumes (user_id, headline, skills, cases_text, experience, phone, incognito)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET headline = excluded.headline,
      skills = excluded.skills, cases_text = excluded.cases_text,
      experience = excluded.experience, phone = excluded.phone,
      incognito = excluded.incognito, updated_at = unixepoch()
  `, [req.user.id, data.headline, data.skills, data.cases_text, data.experience, data.phone, Number(data.incognito)]);
  await getResume(req, res);
}
