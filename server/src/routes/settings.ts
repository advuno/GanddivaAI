import { Router } from 'express';
import { getSettings, updateSettings, getModels } from '../controllers/settingsController';

const router = Router();
router.get('/', getSettings);
router.post('/', updateSettings);
router.get('/models', getModels);
export default router;
