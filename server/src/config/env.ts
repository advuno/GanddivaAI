import 'dotenv/config';

// NOTE: NOT 'as const' — these fields are mutated at runtime when the user
// saves settings via the UI (settingsController calls env.xxx = yyy directly).
export const env = {
  port: parseInt(process.env.PORT ?? '3737', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',

  // LLM
  llmProvider: (process.env.LLM_PROVIDER ?? 'openrouter') as 'openrouter' | 'ollama',
  openRouterKey: process.env.OPENROUTER_KEY ?? '',
  openRouterBaseUrl: process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1',
  openRouterModel: process.env.OPENROUTER_MODEL ?? 'anthropic/claude-3.5-sonnet',
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL ?? 'http://localhost:11434',
  ollamaModel: process.env.OLLAMA_MODEL ?? 'llama3.2',

  // ASR
  asrProvider: (process.env.ASR_PROVIDER ?? 'whisper') as 'whisper' | 'deepgram' | 'assemblyai',
  whisperModel: process.env.WHISPER_MODEL ?? 'base.en',
  deepgramApiKey: process.env.DEEPGRAM_API_KEY ?? '',
  assemblyaiApiKey: process.env.ASSEMBLYAI_API_KEY ?? '',

  // Storage
  sqlitePath: process.env.SQLITE_PATH ?? './data/gandiva.db',
  vectorDbPath: process.env.VECTOR_DB_PATH ?? './data/vectordb',
  uploadPath: process.env.UPLOAD_PATH ?? './data/uploads',

  // Security
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
