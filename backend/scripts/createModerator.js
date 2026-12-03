import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { initDb } from '../config/db.js';

const email = z.string().email().parse(process.env.MODERATOR_EMAIL).toLowerCase();
const password = z.string().min(12).max(72)
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72).parse(process.env.MODERATOR_PASSWORD);
const db = await initDb();
try {
  await db.run('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    ['Модератор', email, await bcrypt.hash(password, 12), 'moderator']);
  console.log('Модератор создан. Пароль в вывод не записывается.');
} finally { await db.close(); }
