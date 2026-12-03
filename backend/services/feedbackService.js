import { transaction } from '../config/db.js';
import { nowSeconds } from '../utils/http.js';

export const FEEDBACK_SECONDS = 72 * 60 * 60;
const HIDE_SECONDS = 24 * 60 * 60;

export async function enforceFeedbackDeadlines(now = nowSeconds()) {
  return transaction(async (db) => {
    // Учитываем и поздние ответы, отправленные во время простоя планировщика.
    const overdue = await db.all(`
      SELECT a.id, a.job_id, j.employer_id FROM applications a
      JOIN jobs j ON j.id = a.job_id
      LEFT JOIN feedback_penalties p ON p.application_id = a.id
      WHERE a.feedback_deadline <= ? AND p.id IS NULL
        AND (a.decided_at IS NULL OR a.decided_at >= a.feedback_deadline)
    `, [now]);
    for (const application of overdue) {
      const result = await db.run(
        'INSERT OR IGNORE INTO feedback_penalties (application_id, created_at) VALUES (?, ?)',
        [application.id, now],
      );
      if (!result.changes) continue;
      await db.run('UPDATE users SET feedback_score = MAX(0, feedback_score - 10) WHERE id = ?', [application.employer_id]);
      await db.run('UPDATE jobs SET hidden_until = MAX(COALESCE(hidden_until, 0), ?) WHERE id = ?',
        [now + HIDE_SECONDS, application.job_id]);
    }
    return overdue.length;
  });
}
