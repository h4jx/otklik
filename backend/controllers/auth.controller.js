import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config/env.js';
import { getDb } from '../config/db.js';
import { HttpError } from '../utils/http.js';

const email = z.string().trim().email('Введите корректную почту').max(254).transform((value) => value.toLowerCase());
const password = z.string().min(10, 'Пароль: минимум 10 символов').max(72, 'Пароль: максимум 72 символа')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Пароль: максимум 72 байта UTF-8');
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Укажите имя или название компании: минимум 2 символа')
    .max(100, 'Имя или название компании: максимум 100 символов'), email, password,
  // Список разрешённых ролей проверяется сервером, даже если подменить форму.
  role: z.enum(['user', 'employer'], { errorMap: () => ({ message: 'Выберите роль соискателя или работодателя' }) }),
}).strict();

function session(user) {
  const { password_hash, ...safeUser } = user;
  const token = jwt.sign({}, config.jwtSecret, {
    subject: String(user.id), expiresIn: '2h', algorithm: 'HS256',
    issuer: 'otklik-api', audience: 'otklik-web',
  });
  return { token, user: safeUser };
}

export async function register(req, res) {
  const data = registerSchema.parse(req.body);
  const hash = await bcrypt.hash(data.password, 12);
  const result = await getDb().run(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
    [data.name, data.email, hash, data.role],
  );
  if (!result.changes) throw new HttpError(409, 'Эта почта уже зарегистрирована. Войдите в существующий аккаунт.');
  res.status(201).json(session(await getDb().get('SELECT * FROM users WHERE id = ?', [result.lastID])));
}

export async function login(req, res) {
  const data = z.object({ email, password: z.string().min(1).max(200) }).parse(req.body);
  const user = await getDb().get('SELECT * FROM users WHERE email = ?', [data.email]);
  if (!user || !await bcrypt.compare(data.password, user.password_hash)) {
    throw new HttpError(401, 'Неверная почта или пароль');
  }
  res.json(session(user));
}

export function me(req, res) { res.json(req.user); }
