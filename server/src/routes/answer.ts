import { Router } from 'express';
import { generateAnswer, generateCodingAnswer, listAnswers } from '../controllers/answerController';

const router = Router();
router.post('/generate', generateAnswer);
router.post('/coding', generateCodingAnswer);
router.get('/session/:sessionId', listAnswers);
export default router;
