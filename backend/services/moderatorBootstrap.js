import bcrypt from 'bcryptjs';
import { z } from 'zod';

const credentials = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(12).max(72)
    .refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
});

// Секреты задаёт администратор окружения, публичная регистрация их не использует.
export async function ensureModerator(db, env = process.env) {
  if (!env.MODERATOR_EMAIL && !env.MODERATOR_PASSWORD) return 'disabled';
  const parsed = credentials.safeParse({ email: env.MODERATOR_EMAIL, password: env.MODERATOR_PASSWORD });
  if (!parsed.success) {
    throw new Error('Set MODERATOR_EMAIL and MODERATOR_PASSWORD (12+ characters, at most 72 UTF-8 bytes).');
  }
  const { email, password } = parsed.data;
  await db.run(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
    ['Модератор', email, await bcrypt.hash(password, 12), 'moderator'],
  );
  const user = await db.get('SELECT role FROM users WHERE email = ?', [email]);
  if (user?.role !== 'moderator') {
    throw new Error('MODERATOR_EMAIL belongs to a non-moderator account. Choose a different email.');
  }
  return 'ready';
}
