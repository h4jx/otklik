import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { getDb } from '../config/db.js';
import { asyncHandler, HttpError } from '../utils/http.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const authorization = req.get('Authorization') || '';
  if (!authorization.startsWith('Bearer ')) throw new HttpError(401, 'Требуется вход');
  let payload;
  try {
    payload = jwt.verify(authorization.slice(7), config.jwtSecret, {
      algorithms: ['HS256'], issuer: 'otklik-api', audience: 'otklik-web',
    });
  } catch {
    throw new HttpError(401, 'Токен недействителен или истёк');
  }
  // Берём актуальную роль из БД, а не из данных, присланных браузером.
  const user = await getDb().get(
    'SELECT id, name, email, role, feedback_score FROM users WHERE id = ?', [payload.sub],
  );
  if (!user) throw new HttpError(401, 'Пользователь не найден');
  req.user = user;
  next();
});

export const checkRole = (roles) => (req, res, next) => {
  if (!req.user) return next(new HttpError(401, 'Требуется вход'));
  if (!roles.includes(req.user.role)) return next(new HttpError(403, 'Недостаточно прав'));
  next();
};
