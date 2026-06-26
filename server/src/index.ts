import http from 'http';
import path from 'path';
import { execSync, spawnSync } from 'child_process';
import { createApp } from './app';
import { initDb, getDb } from './config/database';
import { initWsServer } from './ws/wsServer';
import { env } from './config/env';
import { logger } from './utils/logger';
import { setLLMProvider } from './services/llm/llmService';
import { initASR } from './services/asr/asrService';

// ── Ensure faster-whisper installed + model downloaded ───────────────────────
function ensureWhisper(): void {
  if (env.asrProvider !== 'whisper') return;

  // 1. Install faster-whisper python package if missing
  const check = spawnSync('python3', ['-c', 'import faster_whisper'], { stdio: 'ignore' });
  if (check.status !== 0) {
    logger.info('faster-whisper not found — installing...');
    try {
      execSync('pip3 install faster-whisper --break-system-packages', { stdio: 'inherit' });
      logger.info('faster-whisper installed ✓');
    } catch {
      logger.warn('Auto-install failed. Run: pip3 install faster-whisper');
      return;
    }
  } else {
    logger.info('faster-whisper already installed ✓');
  }

  // 2. Download model SYNCHRONOUSLY with visible progress before server starts.
  //    The download script checks if model.bin exists and skips if already cached.
  const downloaderScript = path.join(__dirname, 'services/asr/whisper_download.py');
  logger.info(`Checking Whisper model '${env.whisperModel}'...`);

  const result = spawnSync('python3', [downloaderScript, env.whisperModel], {
    stdio: 'inherit',   // all output (tqdm progress bars) visible in terminal
    // No timeout — download completes however long it takes
  });

  if (result.status !== 0) {
    logger.warn(
      `Whisper model download failed (exit ${result.status}). ` +
      `ASR will not work until model is downloaded.`
    );
  }
}


// ── Restore persisted settings from SQLite into runtime env ──────────────────
// Without this, every restart ignores the user's saved model/provider choices
// and falls back to .env defaults.
function applyPersistedSettings(): void {
  try {
    const db = getDb();
    const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
    if (rows.length === 0) return;

    const s: Record<string, string> = {};
    for (const row of rows) s[row.key] = row.value;

    // Write DB values over .env defaults
    if (s['llm_provider'])     (env as any).llmProvider     = s['llm_provider'];
    if (s['openrouter_model']) (env as any).openRouterModel  = s['openrouter_model'];
    if (s['ollama_model'])     (env as any).ollamaModel      = s['ollama_model'];
    if (s['asr_provider'])     (env as any).asrProvider      = s['asr_provider'];

    // whisper_model: .env wins if explicitly set, otherwise use DB value
    if (s['whisper_model'] && !process.env.WHISPER_MODEL) {
      (env as any).whisperModel = s['whisper_model'];
    }

    // Re-init the LLM singleton with the restored model
    const provider = (s['llm_provider'] ?? env.llmProvider) as 'openrouter' | 'ollama';
    const model    = s['openrouter_model'] ?? s['ollama_model'];
    if (provider || model) setLLMProvider(provider, model);

    logger.info(
      `Settings restored from DB — ` +
      `LLM: ${env.llmProvider} (${env.openRouterModel}) | ` +
      `ASR: ${env.asrProvider} (${env.whisperModel})`
    );
  } catch (err: any) {
    logger.warn('Could not restore persisted settings', { err: err.message });
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  // 1. Init DB first so applyPersistedSettings can read from it
  initDb();

  // 2. Overlay DB settings onto env (model, provider, ASR) before anything else
  applyPersistedSettings();

  // 3. Download model synchronously — server blocks here until model.bin exists
  ensureWhisper();

  // 4. Now model is confirmed present — start the ASR sidecar process
  initASR();

  // 5. Create HTTP + WebSocket server
  const app = createApp();
  const server = http.createServer(app);
  initWsServer(server);

  const bindHost = process.env.BIND_HOST ?? '127.0.0.1';
  server.listen(env.port, bindHost, () => {
    logger.info(`GandivaAI server running on http://${bindHost}:${env.port}`);
    logger.info(`LLM: ${env.llmProvider} (${env.openRouterModel}) | ASR: ${env.asrProvider} (${env.whisperModel})`);
  });

  process.on('SIGTERM', () => server.close(() => process.exit(0)));
  process.on('SIGINT',  () => server.close(() => process.exit(0)));
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
