import { Router } from 'express';
import { startSession, endSession, listSessions, getSession } from '../controllers/sessionController';

const router = Router();
router.post('/', startSession);
router.put('/:id/end', endSession);
router.get('/', listSessions);
router.get('/:id', getSession);
export default router;
