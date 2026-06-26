import { RequestHandler } from 'express';
import { v4 as uuid } from 'uuid';
import { getLLMProvider, setLLMProvider } from '../services/llm/llmService';
import { buildPrompt } from '../services/prompt/promptBuilder';
import { transcriptManager } from '../services/transcript/transcriptManager';
import { getDb } from '../config/database';
import { detectQuestionType } from '../services/questionDetector/questionDetectorService';
import { logger } from '../utils/logger';
import type { LLMMessage } from '../services/llm/types';

export const generateAnswer: RequestHandler = async (req, res) => {
  const { questionText, questionType, sessionId, resumeId, jdId, screenCapture } = req.body;

  if (!questionText) { res.status(400).json({ error: 'questionText required' }); return; }

  try {
    const type = questionType ?? detectQuestionType(questionText).type;
    const transcript = transcriptManager.getRecentText(6);

    // Fetch last 3 Q&A pairs from this session so AI has conversation memory
    const conversationHistory: { question: string; answer: string }[] = sessionId
      ? (getDb()
          .prepare(`SELECT question_text, answer_text FROM answers
                    WHERE session_id = ? ORDER BY created_at DESC LIMIT 3`)
          .all(sessionId) as { question_text: string; answer_text: string }[])
          .reverse()
          .map((r) => ({ question: r.question_text, answer: r.answer_text }))
      : [];

    const messages = await buildPrompt({
      questionText,
      questionType: type,
      transcript,
      activeResumeId: resumeId,
      activeJdId: jdId,
      conversationHistory,
      screenCapture: screenCapture ?? null,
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

// ── Screen Analyzer ───────────────────────────────────────────────────────────
// Takes a base64 screenshot, uses vision LLM to extract the question/content,
// then generates a full answer. No voice/transcript required.
export const analyzeScreen: RequestHandler = async (req, res) => {
  const { imageBase64, sessionId, resumeId } = req.body;
  if (!imageBase64) { res.status(400).json({ error: 'imageBase64 required' }); return; }

  try {
    const llm = getLLMProvider();
    const t0 = Date.now();

    // Step 1: Vision LLM — extract question/problem from screen
    const visionMessages: LLMMessage[] = [
      {
        role: 'system',
        content: 'You are analyzing a screenshot from an interview or coding platform. ' +
          'Extract the main question, problem statement, or topic being discussed. ' +
          'Return ONLY the extracted question/content, nothing else.',
      },
      {
        role: 'user',
        content: [
          {
            type: 'image_url',
            image_url: { url: `data:image/png;base64,${imageBase64}` },
          },
          {
            type: 'text',
            text: 'What is the main question or problem shown on this screen?',
          },
        ],
      },
    ];

    const extracted = await llm.complete(visionMessages, { maxTokens: 400 });
    const questionText = extracted.text.trim();

    if (!questionText || questionText.length < 5) {
      res.status(422).json({ error: 'Could not extract a question from the screenshot' });
      return;
    }

    logger.info(`Screen analyzed — extracted: "${questionText.slice(0, 80)}..."`);

    // Step 2: Generate full answer for the extracted question
    const type = detectQuestionType(questionText).type;
    const transcript = transcriptManager.getRecentText(4);

    const conversationHistory: { question: string; answer: string }[] = sessionId
      ? (getDb()
          .prepare(`SELECT question_text, answer_text FROM answers
                    WHERE session_id = ? ORDER BY created_at DESC LIMIT 3`)
          .all(sessionId) as { question_text: string; answer_text: string }[])
          .reverse()
          .map((r) => ({ question: r.question_text, answer: r.answer_text }))
      : [];

    const messages = await buildPrompt({
      questionText,
      questionType: type,
      transcript,
      activeResumeId: resumeId,
      conversationHistory,
    });

    const answer = await llm.complete(messages, { maxTokens: 1400 });

    // Persist the answer
    const answerId = uuid();
    if (sessionId) {
      getDb()
        .prepare(`INSERT INTO answers (id, session_id, question_text, answer_text, answer_format, model_used, latency_ms)
                  VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(answerId, sessionId, questionText, answer.text, type, answer.model, Date.now() - t0);
    }

    res.json({
      id: answerId,
      questionText,
      questionType: type,
      answerText: answer.text,
      model: answer.model,
      latencyMs: Date.now() - t0,
    });
  } catch (err: any) {
    logger.error('Screen analysis failed', { err: err.message });
    res.status(500).json({ error: err.message });
  }
};

