import { Router } from 'express';
import { getResume, saveResume } from '../controllers/resumes.controller.js';
import { authenticate, checkRole } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate, checkRole(['user']));
router.get('/mine', asyncHandler(getResume));
router.put('/mine', asyncHandler(saveResume));
export default router;
