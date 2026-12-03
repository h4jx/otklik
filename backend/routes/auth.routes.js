import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { login, me, register } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: 'draft-7', legacyHeaders: false,
  message: { message: 'Слишком много попыток. Повторите позже.' } });
router.post('/register', authLimit, asyncHandler(register));
router.post('/login', authLimit, asyncHandler(login));
router.get('/me', authenticate, me);
export default router;
