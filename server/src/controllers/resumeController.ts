import { RequestHandler } from 'express';
import { v4 as uuid } from 'uuid';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env';
import { getDb } from '../config/database';
import { extractText } from '../utils/pdfParser';
import { chunkText } from '../utils/chunker';
import { ragService } from '../services/rag/ragService';
import { logger } from '../utils/logger';

// Multer setup
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(env.uploadPath, { recursive: true });
    cb(null, env.uploadPath);
  },
  filename: (_req, file, cb) => cb(null, `${uuid()}${path.extname(file.originalname)}`),
});

export const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['.pdf', '.docx', '.doc', '.txt', '.md'];
    if (allowed.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
    else cb(new Error('Unsupported file type'));
  },
});

export const uploadResume: RequestHandler = async (req, res) => {
  try {
    if (!req.file) { res.status(400).json({ error: 'No file uploaded' }); return; }

    const id = uuid();
    const rawText = await extractText(req.file.path);
    const chunks = chunkText(rawText);

    getDb()
      .prepare('INSERT INTO resumes (id, filename, raw_text) VALUES (?, ?, ?)')
      .run(id, req.file.originalname, rawText);

    // Index in background
    setImmediate(async () => {
      try {
        await ragService.addChunks(id, 'resume', chunks);
        logger.info(`Resume indexed: ${id}`);
      } catch (e: any) {
        logger.error('Resume indexing failed', { err: e.message });
      }
    });

    res.json({ id, filename: req.file.originalname, chunks: chunks.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const listResumes: RequestHandler = (_req, res) => {
  const rows = getDb().prepare('SELECT id, filename, indexed_at, is_active FROM resumes ORDER BY indexed_at DESC').all();
  res.json(rows);
};

export const deleteResume: RequestHandler = (req, res) => {
  const { id } = req.params;
  getDb().prepare('DELETE FROM resumes WHERE id = ?').run(id);
  ragService.removeDoc(id);
  res.json({ ok: true });
};

export const setActiveResume: RequestHandler = (req, res) => {
  const { id } = req.params;
  getDb().prepare('UPDATE resumes SET is_active = 0').run();
  getDb().prepare('UPDATE resumes SET is_active = 1 WHERE id = ?').run(id);
  res.json({ ok: true });
};
