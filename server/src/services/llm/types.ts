export type LLMContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | LLMContentPart[];
}


export interface LLMResponse {
  text: string;
  model: string;
  latencyMs: number;
}

export interface LLMProvider {
  complete(messages: LLMMessage[], opts?: { maxTokens?: number; temperature?: number }): Promise<LLMResponse>;
  name: string;
}
