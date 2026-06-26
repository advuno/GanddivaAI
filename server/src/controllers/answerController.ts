import { RequestHandler } from 'express';
import { v4 as uuid } from 'uuid';
import { getLLMProvider, setLLMProvider } from '../services/llm/llmService';
import { buildPrompt } from '../services/prompt/promptBuilder';
import { transcriptManager } from '../services/transcript/transcriptManager';
import { getDb } from '../config/database';
import { detectQuestionType } from '../services/questionDetector/questionDetectorService';
import { logger } from '../utils/logger';

export const generateAnswer: RequestHandler = async (req, res) => {
  const { questionText, questionType, sessionId, resumeId, jdId } = req.body;

  if (!questionText) { res.status(400).json({ error: 'questionText required' }); return; }

  try {
    const type = questionType ?? detectQuestionType(questionText).type;
    const transcript = transcriptManager.getRecentText(6);

    const messages = await buildPrompt({
      questionText,
      questionType: type,
      transcript,
      activeResumeId: resumeId,
      activeJdId: jdId,
    });

    const llm = getLLMProvider();
    const response = await llm.complete(messages, { maxTokens: 1400 });

    // Persist
    const answerId = uuid();
    if (sessionId) {
      getDb()
        .prepare(`INSERT INTO answers (id, session_id, question_text, answer_text, answer_format, model_used, latency_ms)
                  VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(answerId, sessionId, questionText, response.text, type, response.model, response.latencyMs);
    }

    res.json({
      id: answerId,
      questionText,
      questionType: type,
      answerText: response.text,
      model: response.model,
      latencyMs: response.latencyMs,
    });
  } catch (err: any) {
    logger.error('Answer generation failed', { err: err.message });
    res.status(500).json({ error: err.message });
  }
};

export const generateCodingAnswer: RequestHandler = async (req, res) => {
  const { problemText, sessionId, resumeId } = req.body;
  if (!problemText) { res.status(400).json({ error: 'problemText required' }); return; }

  try {
    const messages = await buildPrompt({
      questionText: problemText,
      questionType: 'coding',
      transcript: transcriptManager.getRecentText(3),
      activeResumeId: resumeId,
    });

    const llm = getLLMProvider();
    const response = await llm.complete(messages, { maxTokens: 2000 });

    res.json({
      problemText,
      answerText: response.text,
      model: response.model,
      latencyMs: response.latencyMs,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

export const listAnswers: RequestHandler = (req, res) => {
  const { sessionId } = req.params;
  const rows = getDb()
    .prepare('SELECT * FROM answers WHERE session_id = ? ORDER BY created_at DESC')
    .all(sessionId);
  res.json(rows);
};
