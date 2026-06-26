import { Router } from 'express';
import { upload, uploadResume, listResumes, deleteResume, setActiveResume } from '../controllers/resumeController';

const router = Router();
router.post('/upload', upload.single('file'), uploadResume);
router.get('/', listResumes);
router.delete('/:id', deleteResume);
router.put('/:id/activate', setActiveResume);
export default router;
