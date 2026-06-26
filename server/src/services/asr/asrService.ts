import { spawn, ChildProcess } from 'child_process';
import * as readline from 'readline';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

export interface ASRResult {
  text: string;
  confidence?: number;
}

// ─── Persistent Whisper process ───────────────────────────────────────────────
// Model is loaded ONCE at startup. Per-chunk latency is <2s vs >30s cold-start.

interface PendingRequest {
  resolve: (result: ASRResult) => void;
  tmpFile: string;
  timer: ReturnType<typeof setTimeout>;
}

let whisperProc: ChildProcess | null = null;
let whisperReady = false;
let whisperStarting = false;
const pendingRequests = new Map<string, PendingRequest>();
let reqCounter = 0;

function getSidecarPath(): string {
  return path.join(__dirname, 'whisper_sidecar.py');
}

function startWhisperProcess(): Promise<void> {
  if (whisperProc && !whisperProc.killed) return Promise.resolve();
  if (whisperStarting) {
    return new Promise<void>((resolve) => {
      const check = setInterval(() => {
        if (whisperReady) { clearInterval(check); resolve(); }
      }, 200);
    });
  }

  whisperStarting = true;
  whisperReady = false;

  return new Promise<void>((resolve, reject) => {
    const sidecar = getSidecarPath();
    const model = env.whisperModel || 'base.en';

    logger.info(`Starting Whisper sidecar (model: ${model}) — loading once...`);

    const proc = spawn('python3', [sidecar, model, 'en'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    whisperProc = proc;

    const rl = readline.createInterface({ input: proc.stdout! });

    rl.on('line', (line) => {
      if (!line.trim()) return;
      try {
        const msg = JSON.parse(line);

        // Startup messages
        if (msg.ready) {
          logger.info(`Whisper ready (model: ${msg.model})`);
          whisperReady = true;
          whisperStarting = false;
          resolve();
          return;
        }
        if (msg.log) {
          logger.info(`[Whisper] ${msg.log}`);
          return;
        }
        if (msg.startup_error) {
          logger.error(`Whisper startup error: ${msg.startup_error}`);
          whisperStarting = false;
          reject(new Error(msg.startup_error));
          return;
        }

        // Transcription response
        const pending = pendingRequests.get(msg.id);
        if (pending) {
          clearTimeout(pending.timer);
          pendingRequests.delete(msg.id);
          fs.unlink(pending.tmpFile, () => {});
          if (msg.ok) {
            logger.info(`Transcript: "${(msg.text || '').slice(0, 80)}"`);
            pending.resolve({ text: msg.text || '' });
          } else {
            logger.warn(`Whisper error for ${msg.id}: ${msg.error}`);
            pending.resolve({ text: '' });
          }
        }
      } catch {
        logger.warn(`Whisper sidecar unparseable: ${line.slice(0, 100)}`);
      }
    });

    proc.stderr!.on('data', (d: Buffer) => {
      const msg = d.toString().trim();
      if (msg) logger.warn(`[Whisper stderr] ${msg.slice(0, 200)}`);
    });

    proc.on('close', (code) => {
      logger.warn(`Whisper sidecar exited (code ${code}) — will restart on next request`);
      whisperProc = null;
      whisperReady = false;
      whisperStarting = false;

      // Fail all pending requests
      for (const [id, pending] of pendingRequests) {
        clearTimeout(pending.timer);
        fs.unlink(pending.tmpFile, () => {});
        pending.resolve({ text: '' });
      }
      pendingRequests.clear();
    });

    proc.on('error', (err) => {
      logger.error('Whisper spawn error', { err: err.message });
      whisperProc = null;
      whisperReady = false;
      whisperStarting = false;
      reject(err);
    });

    // Allow up to 120s — first run downloads ~150MB model; subsequent runs load from cache in <5s
    setTimeout(() => {
      if (!whisperReady) {
        logger.warn('Whisper model load timed out after 120s');
        whisperStarting = false;
        resolve();
      }
    }, 120_000);
  });
}

// Called explicitly from index.ts AFTER the model download is confirmed complete.
// Do NOT auto-start at import time — model may not exist yet.
export function initASR(): void {
  startWhisperProcess().catch((err) =>
    logger.warn('Whisper startup failed', { err: err.message })
  );
}

// ─── Dispatch ────────────────────────────────────────────────────────────────
export async function transcribeBuffer(audioBuffer: Buffer): Promise<ASRResult> {
  switch (env.asrProvider) {
    case 'deepgram':   return transcribeDeepgram(audioBuffer);
    case 'assemblyai': return transcribeAssemblyAI(audioBuffer);
    default:           return transcribeWhisper(audioBuffer);
  }
}

// ─── Whisper via persistent sidecar ─────────────────────────────────────────
async function transcribeWhisper(audioBuffer: Buffer): Promise<ASRResult> {
  // Wait up to 60s for model to become ready (first-time load from cache)
  if (!whisperReady) {
    try { await startWhisperProcess(); } catch {}
    if (!whisperReady) {
      // Poll every 500ms, up to 60s total
      for (let i = 0; i < 120 && !whisperReady; i++) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    if (!whisperReady) {
      logger.warn('Whisper still not ready after 60s wait — dropping chunk');
      return { text: '' };
    }
  }


  return new Promise<ASRResult>((resolve) => {
    const tmpFile = path.join(os.tmpdir(), `gandiva_${Date.now()}.wav`);
    fs.writeFileSync(tmpFile, audioBuffer);

    const id = `req_${++reqCounter}`;

    // Timeout per request — if no response in 30s, skip
    const timer = setTimeout(() => {
      pendingRequests.delete(id);
      fs.unlink(tmpFile, () => {});
      logger.warn(`Whisper request ${id} timed out`);
      resolve({ text: '' });
    }, 30_000);

    pendingRequests.set(id, { resolve, tmpFile, timer });

    // Send request to sidecar via stdin
    const req = JSON.stringify({ id, file: tmpFile }) + '\n';
    try {
      whisperProc?.stdin?.write(req);
    } catch (err: any) {
      logger.error('Failed to write to Whisper stdin', { err: err.message });
      clearTimeout(timer);
      pendingRequests.delete(id);
      fs.unlink(tmpFile, () => {});
      resolve({ text: '' });
    }
  });
}

// ─── Deepgram (cloud) ────────────────────────────────────────────────────────
async function transcribeDeepgram(audioBuffer: Buffer): Promise<ASRResult> {
  if (!env.deepgramApiKey) {
    logger.warn('Deepgram API key not set, falling back to whisper');
    return transcribeWhisper(audioBuffer);
  }

  const response = await fetch('https://api.deepgram.com/v1/listen?model=nova-2&language=en', {
    method: 'POST',
    headers: {
      Authorization: `Token ${env.deepgramApiKey}`,
      'Content-Type': 'audio/wav',
    },
    body: audioBuffer,
  });

  const data = (await response.json()) as any;
  const text = data?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? '';
  return { text };
}

// ─── AssemblyAI (cloud) ──────────────────────────────────────────────────────
async function transcribeAssemblyAI(audioBuffer: Buffer): Promise<ASRResult> {
  if (!env.assemblyaiApiKey) {
    logger.warn('AssemblyAI API key not set, falling back to whisper');
    return transcribeWhisper(audioBuffer);
  }

  const upload = await fetch('https://api.assemblyai.com/v2/upload', {
    method: 'POST',
    headers: { authorization: env.assemblyaiApiKey, 'content-type': 'application/octet-stream' },
    body: audioBuffer,
  });
  const { upload_url } = (await upload.json()) as any;

  const req = await fetch('https://api.assemblyai.com/v2/transcript', {
    method: 'POST',
    headers: { authorization: env.assemblyaiApiKey, 'content-type': 'application/json' },
    body: JSON.stringify({ audio_url: upload_url, language_code: 'en' }),
  });
  const { id } = (await req.json()) as any;

  for (let i = 0; i < 30; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const poll = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
      headers: { authorization: env.assemblyaiApiKey },
    });
    const result = (await poll.json()) as any;
    if (result.status === 'completed') return { text: result.text ?? '' };
    if (result.status === 'error') break;
  }

  return { text: '' };
}
