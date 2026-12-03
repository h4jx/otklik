import { Router } from 'express';
import { createJob, listJobs, moderateJob, moderationQueue, myJobs } from '../controllers/jobs.controller.js';
import { authenticate, checkRole } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.get('/', asyncHandler(listJobs));
router.use(authenticate);
router.get('/mine', checkRole(['employer']), asyncHandler(myJobs));
router.get('/moderation', checkRole(['moderator']), asyncHandler(moderationQueue));
router.post('/', checkRole(['employer']), asyncHandler(createJob));
router.patch('/:id/moderation', checkRole(['moderator']), asyncHandler(moderateJob));
export default router;
