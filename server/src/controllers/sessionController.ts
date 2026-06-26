import { RequestHandler } from 'express';
import { v4 as uuid } from 'uuid';
import { getDb } from '../config/database';
import { transcriptManager } from '../services/transcript/transcriptManager';

export const startSession: RequestHandler = (req, res) => {
  const id = uuid();
  const { job_title, company, resume_id, jd_id } = req.body;
  getDb()
    .prepare('INSERT INTO sessions (id, job_title, company, resume_id, jd_id) VALUES (?, ?, ?, ?, ?)')
    .run(id, job_title ?? null, company ?? null, resume_id ?? null, jd_id ?? null);

  transcriptManager.startSession(id);
  res.json({ sessionId: id });
};

export const endSession: RequestHandler = (req, res) => {
  const { id } = req.params;
  getDb()
    .prepare("UPDATE sessions SET ended_at = datetime('now') WHERE id = ?")
    .run(id);
  transcriptManager.endSession();
  res.json({ ok: true });
};

export const listSessions: RequestHandler = (_req, res) => {
  const rows = getDb().prepare('SELECT * FROM sessions ORDER BY started_at DESC LIMIT 50').all();
  res.json(rows);
};

export const getSession: RequestHandler = (req, res) => {
  const row = getDb().prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
  if (!row) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(row);
};
