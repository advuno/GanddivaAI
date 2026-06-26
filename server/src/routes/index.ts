import { Router } from 'express';
import sessionRoutes from './session';
import resumeRoutes from './resume';
import answerRoutes from './answer';
import settingsRoutes from './settings';
import transcriptRoutes from './transcript';
import { ocrImage } from '../controllers/ocrController';

const router = Router();
router.use('/sessions', sessionRoutes);
router.use('/resumes', resumeRoutes);
router.use('/answers', answerRoutes);
router.use('/settings', settingsRoutes);
router.use('/transcript', transcriptRoutes);
router.post('/ocr', ocrImage);
router.get('/health', (_req, res) => res.json({ status: 'ok', version: '1.0.0' }));
export default router;
