import { Router } from 'express';
import * as controller from '../controllers/applications.controller.js';
import { authenticate, checkRole } from '../middleware/authMiddleware.js';
import { asyncHandler } from '../utils/http.js';

const router = Router();
router.use(authenticate);
router.post('/', checkRole(['user']), asyncHandler(controller.apply));
router.get('/mine', checkRole(['user']), asyncHandler(controller.myApplications));
router.get('/incoming', checkRole(['employer']), asyncHandler(controller.employerApplications));
router.get('/:id', checkRole(['employer']), asyncHandler(controller.getApplication));
router.post('/:id/open', checkRole(['employer']), asyncHandler(controller.openApplication));
router.patch('/:id/decision', checkRole(['employer']), asyncHandler(controller.decideApplication));
router.post('/:id/contact-request', checkRole(['employer']), asyncHandler(controller.requestContacts));
router.patch('/contact-requests/:id', checkRole(['user']), asyncHandler(controller.decideContacts));
export default router;
