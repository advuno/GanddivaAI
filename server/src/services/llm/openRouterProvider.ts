import OpenAI from 'openai';
import { env } from '../../config/env';
import type { LLMMessage, LLMProvider, LLMResponse } from './types';

export class OpenRouterProvider implements LLMProvider {
  private _model: string;

  constructor(model?: string) {
    this._model = model ?? env.openRouterModel;
  }

  get name() { return `openrouter:${this._model}`; }

  set model(m: string) { this._model = m; }

  private client = new OpenAI({
    apiKey: env.openRouterKey,
    baseURL: env.openRouterBaseUrl,
    defaultHeaders: {
      'HTTP-Referer': 'https://gandivai.app',
      'X-Title': 'GandivaAI',
    },
  });

  async complete(
    messages: LLMMessage[],
    opts: { maxTokens?: number; temperature?: number } = {}
  ): Promise<LLMResponse> {
    const start = Date.now();
    const res = await this.client.chat.completions.create({
      model: this._model,
      messages,
      max_tokens: opts.maxTokens ?? 1024,
      temperature: opts.temperature ?? 0.4,
    });
    return {
      text: res.choices[0]?.message?.content ?? '',
      model: this.name,
      latencyMs: Date.now() - start,
    };
  }
}
