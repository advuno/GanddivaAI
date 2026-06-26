export type QuestionType = 'behavioral' | 'technical' | 'coding' | 'system_design' | 'hr' | 'unknown';

export interface TranscriptEntry {
  id: string;
  speaker: 'interviewer' | 'candidate' | 'unknown';
  text: string;
  timestamp: string;
  isQuestion: boolean;
  questionType: QuestionType;
}

export interface AnswerPayload {
  questionId?: string;
  questionText: string;
  questionType: QuestionType;
  answerText: string;
  model: string;
  latencyMs: number;
}

export interface Resume {
  id: string;
  filename: string;
  indexed_at: string;
  is_active: number;
}

export interface Session {
  id: string;
  job_title?: string;
  company?: string;
  resume_id?: string;
  jd_id?: string;
  started_at: string;
  ended_at?: string;
}

export interface Settings {
  llmProvider: string;
  openRouterModel: string;
  ollamaModel: string;
  asrProvider: string;
  whisperModel: string;
}

export interface ModelsConfig {
  llmProviders: string[];
  openRouterModels: string[];
  asrProviders: string[];
  whisperModels: string[];
}

export type WSMessage =
  | { type: 'connected'; payload: { version: string } }
  | { type: 'transcript'; payload: TranscriptEntry }
  | { type: 'question_detected'; payload: TranscriptEntry }
  | { type: 'answer'; payload: AnswerPayload }
  | { type: 'session_started'; payload: { sessionId: string } }
  | { type: 'session_ended'; payload: {} }
  | { type: 'pong'; payload: {} }
  | { type: 'error'; payload: { message: string } };
