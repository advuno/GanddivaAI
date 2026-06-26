import axios from 'axios';
import { env } from '../../config/env';
import type { LLMMessage, LLMProvider, LLMResponse } from './types';

export class OllamaProvider implements LLMProvider {
  private _model: string;

  constructor(model?: string) {
    this._model = model ?? env.ollamaModel;
  }

  get name() { return `ollama:${this._model}`; }

  set model(m: string) { this._model = m; }

  async complete(
    messages: LLMMessage[],
    opts: { maxTokens?: number; temperature?: number } = {}
  ): Promise<LLMResponse> {
    const start = Date.now();

    const response = await axios.post(`${env.ollamaBaseUrl}/api/chat`, {
      model: this._model,
      messages,
      options: {
        temperature: opts.temperature ?? 0.4,
        num_predict: opts.maxTokens ?? 1024,
      },
      stream: false,
    });

    return {
      text: response.data?.message?.content ?? '',
      model: this.name,
      latencyMs: Date.now() - start,
    };
  }
}
