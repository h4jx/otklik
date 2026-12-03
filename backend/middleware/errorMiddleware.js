export function errorMiddleware(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.name === 'ZodError') {
    return res.status(400).json({ message: error.issues.map((issue) => issue.message).join('; ') });
  }
  if (error.code === 'SQLITE_CONSTRAINT' && /UNIQUE constraint/.test(error.message)) {
    return res.status(409).json({ message: 'Такая запись уже существует' });
  }
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Некорректный JSON' });
  const status = error.status >= 400 && error.status <= 599 ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ message: status >= 500 ? 'Ошибка сервера' : error.message });
}
