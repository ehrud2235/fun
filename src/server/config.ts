import Anthropic from '@anthropic-ai/sdk';
import { MockProvider } from '../core/mock/MockProvider';
import type { ModelProvider, Price } from '../core/ModelGateway';
import { AnthropicProvider, newestOpus } from './providers/AnthropicProvider';
import { OpenAICompatibleProvider } from './providers/OpenAICompatibleProvider';

type Env = Record<string, string | undefined>;

/** 환경변수를 보고 모델을 고른다. 설정이 잘못됐으면 Mock 으로 넘어가지 않고 멈춘다. */
export async function createProvider(env: Env): Promise<ModelProvider> {
  const choice = env.LLM_PROVIDER || (env.ANTHROPIC_API_KEY ? 'anthropic' : env.LLM_BASE_URL ? 'openai-compatible' : 'mock');
  switch (choice) {
    case 'mock':
      return new MockProvider();
    case 'anthropic': {
      const client = new Anthropic(env.ANTHROPIC_API_KEY ? { apiKey: env.ANTHROPIC_API_KEY } : {});
      return new AnthropicProvider(client, env.LLM_MODEL || (await newestOpus(client)));
    }
    case 'openai-compatible':
      if (!env.LLM_BASE_URL || !env.LLM_MODEL) throw new Error('LLM_BASE_URL 과 LLM_MODEL 을 모두 적어 주세요.');
      return new OpenAICompatibleProvider({ baseUrl: env.LLM_BASE_URL, model: env.LLM_MODEL, ...(env.LLM_API_KEY ? { key: env.LLM_API_KEY } : {}) });
    default:
      throw new Error(`LLM_PROVIDER 값을 알 수 없습니다: ${choice}`);
  }
}

export function readPrice(env: Env): Price | undefined {
  const input = Number(env.LLM_PRICE_INPUT);
  const output = Number(env.LLM_PRICE_OUTPUT);
  return env.LLM_PRICE_INPUT && env.LLM_PRICE_OUTPUT && input >= 0 && output >= 0 ? { input, output } : undefined;
}
