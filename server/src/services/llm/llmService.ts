import { env } from '../../config/env';
import { OpenRouterProvider } from './openRouterProvider';
import { OllamaProvider } from './ollamaProvider';
import type { LLMProvider } from './types';
import { logger } from '../../utils/logger';

let _provider: LLMProvider | null = null;

export function getLLMProvider(): LLMProvider {
  if (_provider) return _provider;
  _provider = buildProvider(env.llmProvider, env.openRouterModel);
  return _provider;
}

/** Switch provider AND/OR model at runtime */
export function setLLMProvider(name: 'openrouter' | 'ollama', model?: string): void {
  _provider = buildProvider(name, model);
  logger.info(`LLM switched to ${_provider.name}`);
}

/** Change just the model on the current provider */
export function setLLMModel(model: string): void {
  if (!_provider) {
    _provider = buildProvider(env.llmProvider, model);
  } else if (_provider instanceof OpenRouterProvider || _provider instanceof OllamaProvider) {
    (_provider as any).model = model;
    logger.info(`LLM model changed to ${model}`);
  }
}

function buildProvider(name: string, model?: string): LLMProvider {
  switch (name) {
    case 'ollama':
      return new OllamaProvider(model);
    case 'openrouter':
    default:
      return new OpenRouterProvider(model);
  }
}

export { LLMProvider };
