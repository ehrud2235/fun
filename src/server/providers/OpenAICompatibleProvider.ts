import { z } from 'zod';
import { ERROR_TEXT, ModelError, type ModelProvider, type ProviderRequest, type ProviderResult } from '../../core/ModelGateway';
import type { ErrorCode } from '../../core/types';

const Completion = z.object({
  model: z.string().optional(),
  choices: z.array(z.object({ message: z.object({ content: z.string().nullish() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).nullish(),
});

const fail = (code: ErrorCode, cause?: unknown) => new ModelError(code, ERROR_TEXT[code], { cause });

/** /chat/completions 를 지원하는 서비스용. OpenAI, Gemini 호환 주소, Ollama 등 */
export class OpenAICompatibleProvider implements ModelProvider {
  readonly id = 'openai-compatible';
  readonly mode = 'live';
  readonly model: string;
  private readonly url: string;
  private readonly key: string | undefined;

  constructor(options: { baseUrl: string; model: string; key?: string }) {
    this.url = options.baseUrl.replace(/\/+$/, '') + '/chat/completions';
    this.model = options.model;
    this.key = options.key;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    // 서비스마다 구조화 출력 지원이 달라서, 스키마는 글로 알려 주고 게이트웨이가 검증한다
    const schema = JSON.stringify(z.toJSONSchema(request.schema));
    const signals = [AbortSignal.timeout(120_000), ...(request.signal ? [request.signal] : [])];
    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(this.key ? { authorization: `Bearer ${this.key}` } : {}) },
        body: JSON.stringify({
          model: this.model,
          response_format: { type: 'json_object' },
          messages: [{ role: 'system', content: `${request.system}\n\n다음 JSON 스키마에 맞는 JSON 객체 하나만 출력하라.\n${schema}` }, ...request.messages],
        }),
        signal: AbortSignal.any(signals),
      });
    } catch (error) {
      throw fail(request.signal?.aborted ? 'cancelled' : 'unavailable', error);
    }
    if (response.status === 401 || response.status === 403) throw fail('auth');
    if (response.status === 429) throw fail('rate_limited');
    if (!response.ok) throw fail('unavailable', `HTTP ${response.status}`);

    const parsed = Completion.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw fail('unavailable', parsed.error);
    const { choices, model, usage } = parsed.data;
    return {
      output: choices[0]!.message.content ?? '',
      model: model ?? this.model,
      ...(usage ? { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens } : {}),
    };
  }
}
