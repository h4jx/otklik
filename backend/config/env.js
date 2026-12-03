import 'dotenv/config';

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || jwtSecret.length < 32 || jwtSecret.startsWith('replace-this')) {
  throw new Error('Set a random JWT_SECRET (32+ characters) in backend/.env.');
}

export const config = {
  port: Number(process.env.PORT || 3001),
  origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  databaseFile: process.env.DATABASE_FILE || './data/otklik.sqlite',
  jwtSecret,
  nominatimSearchUrl: process.env.NOMINATIM_SEARCH_URL?.trim() || 'https://nominatim.openstreetmap.org/search',
  nominatimUserAgent: process.env.NOMINATIM_USER_AGENT?.trim() || 'OtklikStudyProject/1.0 (+https://github.com/h4jx/otklik-)',
};
