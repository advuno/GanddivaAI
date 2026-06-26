import { Router } from 'express';
import { generateAnswer, generateCodingAnswer, listAnswers, analyzeScreen } from '../controllers/answerController';

const router = Router();
router.post('/generate', generateAnswer);
router.post('/coding', generateCodingAnswer);
router.post('/analyze-screen', analyzeScreen);
router.get('/session/:sessionId', listAnswers);
export default router;
