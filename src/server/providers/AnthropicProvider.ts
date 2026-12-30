import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { ERROR_TEXT, ModelError, type ModelProvider, type ProviderRequest, type ProviderResult } from '../../core/ModelGateway';
import type { ErrorCode } from '../../core/types';

const fail = (code: ErrorCode, cause: unknown) => new ModelError(code, ERROR_TEXT[code], { cause });

function toModelError(error: unknown): ModelError {
  if (error instanceof ModelError) return error;
  if (error instanceof Anthropic.APIUserAbortError) return fail('cancelled', error);
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return fail('auth', error);
  if (error instanceof Anthropic.RateLimitError) return fail('rate_limited', error);
  return fail('unavailable', error);
}

/** 모델 이름을 정해 주지 않으면 계정에서 쓸 수 있는 가장 최근 Opus 를 고른다 */
export async function newestOpus(client: Anthropic): Promise<string> {
  const found: { id: string; created_at: string }[] = [];
  for await (const model of client.models.list()) if (model.id.startsWith('claude-opus')) found.push(model);
  found.sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (!found[0]) throw new Error('이 계정에서 쓸 수 있는 Opus 모델이 없습니다. LLM_MODEL 을 직접 적어 주세요.');
  return found[0].id;
}

export class AnthropicProvider implements ModelProvider {
  readonly id = 'anthropic';
  readonly mode = 'live';
  readonly model: string;
  private readonly client: Anthropic;

  constructor(client: Anthropic, model: string) {
    this.client = client;
    this.model = model;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    try {
      const response = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: request.maxTokens,
          // 한 대결 안에서 AI 마다 system 이 같으므로 캐시해 두고 다시 쓴다
          system: [{ type: 'text', text: request.system, cache_control: { type: 'ephemeral' } }],
          messages: request.messages,
          output_config: { effort: request.effort, format: betaZodOutputFormat(request.schema) },
          // 안전 분류기가 잘못 막으면 다른 모델이 이어받는다
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
        },
        { timeout: 120_000, ...(request.signal ? { signal: request.signal } : {}) },
      );
      if (response.stop_reason === 'refusal') throw fail('refused', response.stop_details);
      const { usage } = response;
      return {
        // 글이 잘렸거나 형식을 못 맞춘 답은 비워서 돌려준다. 게이트웨이가 다시 묻는다.
        output: response.stop_reason === 'end_turn' ? response.content.map((b) => (b.type === 'text' ? b.text : '')).join('') : '',
        model: response.model,
        inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
        outputTokens: usage.output_tokens,
      };
    } catch (error) {
      throw toModelError(error);
    }
  }
}
