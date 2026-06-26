import { WebSocketServer, WebSocket } from 'ws';
import { Server } from 'http';
import { transcriptManager } from '../services/transcript/transcriptManager';
import { transcribeBuffer } from '../services/asr/asrService';
import { getLLMProvider } from '../services/llm/llmService';
import { buildPrompt } from '../services/prompt/promptBuilder';
import { logger } from '../utils/logger';

interface SessionState {
  sessionId: string;
  activeResumeId?: string;
  activeJdId?: string;
}

const clients = new Map<WebSocket, SessionState>();

export function initWsServer(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Forward transcript events to all clients in the same session
  transcriptManager.on('entry', (entry) => {
    broadcast({ type: 'transcript', payload: entry });
  });

  transcriptManager.on('question', async (entry) => {
    broadcast({ type: 'question_detected', payload: entry });

    // Auto-generate answer
    try {
      // Get any client's session state (all share the same session for now)
      const state = [...clients.values()][0];
      const messages = await buildPrompt({
        questionText: entry.text,
        questionType: entry.questionType,
        transcript: transcriptManager.getRecentText(6),
        activeResumeId: state?.activeResumeId,
        activeJdId: state?.activeJdId,
      });

      const llm = getLLMProvider();
      const response = await llm.complete(messages, { maxTokens: 1200 });

      broadcast({
        type: 'answer',
        payload: {
          questionId: entry.id,
          questionText: entry.text,
          questionType: entry.questionType,
          answerText: response.text,
          model: response.model,
          latencyMs: response.latencyMs,
        },
      });
    } catch (err: any) {
      logger.error('Auto-answer failed', { err: err.message });
      broadcast({ type: 'error', payload: { message: 'Failed to generate answer' } });
    }
  });

  wss.on('connection', (ws, req) => {
    logger.info('WS client connected');
    clients.set(ws, { sessionId: '' });

    ws.on('message', async (raw, isBinary) => {
      // isBinary flag is reliably set by the ws library
      if (isBinary || Buffer.isBuffer(raw) && !looksLikeJson(raw)) {
        const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer);
        logger.info(`Audio chunk received: ${buf.length} bytes`);
        await handleAudioChunk(buf);
        return;
      }

      try {
        const msg = JSON.parse(raw.toString());
        await handleMessage(ws, msg);
      } catch {
        // Last resort: treat as binary audio
        try {
          const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw.toString());
          if (buf.length > 100) {
            logger.info(`Audio chunk (fallback): ${buf.length} bytes`);
            await handleAudioChunk(buf);
          }
        } catch {}
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      logger.info('WS client disconnected');
    });

    ws.on('error', (err) => logger.error('WS error', { err: err.message }));

    // Ack
    ws.send(JSON.stringify({ type: 'connected', payload: { version: '1.0.0' } }));
  });

  return wss;
}

function looksLikeJson(buf: Buffer): boolean {
  if (buf.length < 2) return false;
  const first = buf[0];
  return first === 0x7b || first === 0x5b; // '{' or '['
}


async function handleMessage(ws: WebSocket, msg: any) {
  const state = clients.get(ws);

  switch (msg.type) {
    case 'session_start':
      if (state) {
        state.sessionId = msg.payload.sessionId;
        state.activeResumeId = msg.payload.resumeId;
        state.activeJdId = msg.payload.jdId;
        transcriptManager.startSession(msg.payload.sessionId);
      }
      send(ws, { type: 'session_started', payload: { sessionId: msg.payload.sessionId } });
      break;

    case 'session_end':
      transcriptManager.endSession();
      send(ws, { type: 'session_ended', payload: {} });
      break;

    case 'transcript_text':
      // Client sends already-transcribed text (e.g., from Web Speech API)
      transcriptManager.addEntry(msg.payload.text, msg.payload.speaker ?? 'unknown');
      break;

    case 'set_context':
      if (state) {
        if (msg.payload.resumeId) state.activeResumeId = msg.payload.resumeId;
        if (msg.payload.jdId) state.activeJdId = msg.payload.jdId;
      }
      break;

    case 'ping':
      send(ws, { type: 'pong', payload: {} });
      break;

    default:
      logger.warn('Unknown WS message type', { type: msg.type });
  }
}

async function correctTranscript(raw: string): Promise<string> {
  // Skip correction for very short fragments
  if (raw.length < 6) return raw;
  try {
    const llm = getLLMProvider();
    const result = await llm.complete([
      {
        role: 'system',
        content:
          'You are a transcript corrector for a technical interview assistant. ' +
          'Fix any speech-to-text errors in the sentence below. ' +
          'Common errors: mishearing technical terms, proper nouns, abbreviations. ' +
          'Return ONLY the corrected sentence — no explanation, no quotes.',
      },
      { role: 'user', content: raw },
    ], { maxTokens: 120 });
    const corrected = result.text.trim();
    // Safety: if LLM returns something wildly different (>3x length), keep original
    if (corrected && corrected.length < raw.length * 3) {
      if (corrected !== raw) logger.info(`Transcript corrected: "${raw}" → "${corrected}"`);
      return corrected;
    }
  } catch {
    // Correction is best-effort — never block the transcript
  }
  return raw;
}

async function handleAudioChunk(buffer: Buffer) {
  try {
    const result = await transcribeBuffer(buffer);
    if (result.text.trim().length > 3) {
      const corrected = await correctTranscript(result.text.trim());
      transcriptManager.addEntry(corrected, 'unknown');
    }
  } catch (err: any) {
    logger.error('ASR error', { err: err.message });
  }
}


function send(ws: WebSocket, msg: object) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(msg: object) {
  const data = JSON.stringify(msg);
  for (const [ws] of clients) {
    if (ws.readyState === WebSocket.OPEN) ws.send(data);
  }
}
