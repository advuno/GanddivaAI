import { RequestHandler } from 'express';
import { getDb } from '../config/database';
import { env } from '../config/env';
import { setLLMProvider, setLLMModel } from '../services/llm/llmService';
import { logger } from '../utils/logger';

export const getSettings: RequestHandler = (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const settings: Record<string, string> = {};
  for (const row of rows) settings[row.key] = row.value;

  // Return merged: DB overrides > .env defaults
  res.json({
    llmProvider: settings['llm_provider'] ?? env.llmProvider,
    openRouterModel: settings['openrouter_model'] ?? env.openRouterModel,
    ollamaModel: settings['ollama_model'] ?? env.ollamaModel,
    asrProvider: settings['asr_provider'] ?? env.asrProvider,
    whisperModel: settings['whisper_model'] ?? env.whisperModel,
  });
};

export const updateSettings: RequestHandler = (req, res) => {
  const db = getDb();
  const upsert = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');

  for (const [key, value] of Object.entries(req.body)) {
    if (value) upsert.run(key, String(value));
  }

  // Apply runtime changes immediately to env (mutable — no 'as const')
  try {
    const provider = req.body.llm_provider as string | undefined;
    const model = (req.body.openrouter_model || req.body.ollama_model) as string | undefined;
    const asrProvider = req.body.asr_provider as string | undefined;
    const whisperModel = req.body.whisper_model as string | undefined;

    if (provider) {
      (env as any).llmProvider = provider;
      setLLMProvider(provider as 'openrouter' | 'ollama', model || undefined);
    } else if (model) {
      setLLMModel(model);
    }

    if (model && provider === 'openrouter') {
      (env as any).openRouterModel = model;
    }

    if (asrProvider) {
      (env as any).asrProvider = asrProvider;
    }

    if (whisperModel) {
      (env as any).whisperModel = whisperModel;
    }
  } catch (e: any) {
    logger.warn('Settings apply failed', { err: e.message });
  }

  logger.info('Settings updated', req.body);
  res.json({ ok: true });
};


export const getModels: RequestHandler = async (_req, res) => {
  // Fetch live model list from OpenRouter using the user's own API key
  let openRouterModels: string[] = [];

  if (env.openRouterKey) {
    try {
      const response = await fetch('https://openrouter.ai/api/v1/models', {
        headers: { Authorization: `Bearer ${env.openRouterKey}` },
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const data = (await response.json()) as { data: { id: string }[] };
        openRouterModels = data.data
          .map((m) => m.id)
          .sort();
      }
    } catch (err: any) {
      logger.warn('Could not fetch OpenRouter models', { err: err.message });
    }
  }

  // Fallback if key missing or fetch failed
  if (openRouterModels.length === 0) {
    openRouterModels = [
      'google/gemini-2.5-flash',
      'anthropic/claude-sonnet-4',
      'deepseek/deepseek-chat-v3-0324',
      'meta-llama/llama-3.3-70b-instruct:free',
      'openai/gpt-4o',
    ];
  }

  res.json({
    llmProviders: ['openrouter', 'ollama'],
    openRouterModels,
    asrProviders: ['whisper', 'deepgram', 'assemblyai'],
    whisperModels: ['tiny.en', 'base.en', 'small.en', 'medium.en', 'large-v3'],
  });
};

