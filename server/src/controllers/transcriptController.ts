import { RequestHandler } from 'express';
import { getDb } from '../config/database';
import { transcriptManager } from '../services/transcript/transcriptManager';

export const getTranscript: RequestHandler = (req, res) => {
  const { sessionId } = req.params;
  const rows = getDb()
    .prepare('SELECT * FROM transcripts WHERE session_id = ? ORDER BY timestamp ASC')
    .all(sessionId);
  res.json(rows);
};

export const getLiveTranscript: RequestHandler = (_req, res) => {
  res.json(transcriptManager.getAll());
};

export const addTranscriptEntry: RequestHandler = (req, res) => {
  const { text, speaker, sessionId } = req.body;
  if (!text) { res.status(400).json({ error: 'text required' }); return; }

  const entry = transcriptManager.addEntry(text, speaker ?? 'unknown');

  if (sessionId) {
    getDb()
      .prepare(`INSERT INTO transcripts (id, session_id, speaker, text, is_question, question_type)
                VALUES (?, ?, ?, ?, ?, ?)`)
      .run(entry.id, sessionId, entry.speaker, entry.text, entry.isQuestion ? 1 : 0, entry.questionType);
  }

  res.json(entry);
};

export const clearLiveTranscript: RequestHandler = (_req, res) => {
  transcriptManager.clear();
  res.json({ ok: true });
};
