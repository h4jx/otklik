import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config/env.js';
import authRoutes from './routes/auth.routes.js';
import jobsRoutes from './routes/jobs.routes.js';
import applicationsRoutes from './routes/applications.routes.js';
import resumesRoutes from './routes/resumes.routes.js';
import locationsRoutes from './routes/locations.routes.js';
import { errorMiddleware } from './middleware/errorMiddleware.js';

export function createApp() {
  const app = express();
  if (process.env.RENDER === 'true') app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.origin }));
  app.use(express.json({ limit: '64kb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, limit: 200, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { message: 'Слишком много запросов' } }));
  app.use('/api/auth', authRoutes);
  app.use('/api/jobs', jobsRoutes);
  app.use('/api/applications', applicationsRoutes);
  app.use('/api/resumes', resumesRoutes);
  app.use('/api/locations', locationsRoutes);
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  if (process.env.SERVE_FRONTEND === 'true') {
    const frontendDirectory = fileURLToPath(new URL('../frontend/dist/', import.meta.url));
    app.use(express.static(frontendDirectory));
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(frontendDirectory, 'index.html'));
    });
  }
  app.use((req, res) => res.status(404).json({ message: 'Маршрут не найден' }));
  app.use(errorMiddleware);
  return app;
}
