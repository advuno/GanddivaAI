import { Router } from 'express';
import { getTranscript, getLiveTranscript, addTranscriptEntry, clearLiveTranscript } from '../controllers/transcriptController';

const router = Router();
router.get('/live', getLiveTranscript);
router.delete('/live', clearLiveTranscript);
router.post('/', addTranscriptEntry);
router.get('/:sessionId', getTranscript);
export default router;
