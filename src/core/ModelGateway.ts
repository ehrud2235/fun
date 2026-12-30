import { z } from 'zod';
import type { ErrorCode, Provenance } from './types';

export type Task =
  | 'training.reply'
  | 'persona.profile'
  | 'signature.create'
  | 'signature.manifest'
  | 'battle.turn'
  | 'battle.judge';

export type Effort = 'low' | 'medium' | 'high';

export interface PromptMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** 어떤 LLM 이든 이 모양만 맞추면 붙일 수 있다 */
export interface ProviderRequest {
  task: Task;
  system: string;
  messages: PromptMessage[];
  schema: z.ZodType;
  effort: Effort;
  maxTokens: number;
  /** 프롬프트를 만든 재료. 실제 LLM 은 쓰지 않고 Mock 만 읽는다. */
  context: unknown;
  /** 몇 번째 시도인지 (1부터) */
  attempt: number;
  signal?: AbortSignal;
}

export interface ProviderResult {
  /** 모델이 쓴 글, 또는 이미 풀린 JSON 값 */
  output: unknown;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface ModelProvider {
  readonly id: string;
  readonly mode: 'live' | 'mock';
  readonly model: string;
  complete(request: ProviderRequest): Promise<ProviderResult>;
}

export class ModelError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ModelError';
    this.code = code;
  }
}

/** 화면에 보여 줄 오류 설명 */
export const ERROR_TEXT: Record<ErrorCode, string> = {
  auth: 'AI 서비스가 인증을 거절했습니다. 서버의 API 키를 확인해 주세요.',
  not_granted: '이 페이지에서 Claude 를 쓰는 것이 허용되지 않았습니다.',
  rate_limited: 'AI 사용 한도에 걸렸습니다. 잠시 뒤에 이어서 진행해 주세요.',
  refused: 'AI가 이 내용에는 답하지 않겠다고 했습니다. 주제나 표현을 바꿔 보세요.',
  invalid_output: 'AI가 정해진 형식으로 답하지 못했습니다. 다시 시도해 주세요.',
  unavailable: 'AI 서비스에 연결하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.',
  cancelled: '진행을 멈췄습니다.',
  rejected: '사무국이 접수하지 않은 내용입니다.',
};

export interface Price {
  /** 100만 토큰당 달러 */
  input: number;
  output: number;
}

export interface ModelCall<T> {
  task: Task;
  system: string;
  messages: PromptMessage[];
  schema: z.ZodType<T>;
  effort: Effort;
  maxTokens?: number;
  context: unknown;
  signal?: AbortSignal;
  /** 형식은 맞지만 내용이 규칙에 어긋나면 이유를 돌려준다. 그 이유를 붙여 한 번 더 묻는다. */
  review?: (data: T) => string | null;
}

export interface ModelReply<T> {
  data: T;
  provenance: Provenance;
  /** 다시 물어도 고쳐지지 않은 문제. 부른 쪽이 직접 다듬는다. */
  unresolved: string | null;
}

/** 모델이 앞뒤에 말을 붙이거나 글 안에서 줄을 그냥 바꿔도 JSON 을 꺼낸다 */
export function parseJson(output: unknown): unknown {
  if (typeof output !== 'string') return output;
  const fenced = output.match(/```(?:json)?\s*([\s\S]*?)```/);
  for (const candidate of [output, fenced?.[1], output.slice(output.indexOf('{'), output.lastIndexOf('}') + 1)]) {
    if (!candidate?.trim()) continue;
    try {
      return JSON.parse(candidate.replace(/[\n\r\t]+/g, ' '));
    } catch {
      // 다음 후보를 본다
    }
  }
  return undefined;
}

/** 형식을 강제할 수 없는 통로에서는 스키마를 글로 알려 준다. 지켰는지는 게이트웨이가 본다. */
export const systemWithSchema = ({ system, schema }: Pick<ProviderRequest, 'system' | 'schema'>) =>
  `${system}\n\n다음 JSON 스키마에 맞는 JSON 객체 하나만 출력하라.\n${JSON.stringify(z.toJSONSchema(schema))}`;

const MAX_ATTEMPTS = 2;

/**
 * 모든 LLM 호출이 지나는 문. 형식 검증, 다시 묻기, 사용량 기록을 맡는다.
 * 실제 LLM 이 실패해도 Mock 으로 몰래 바꾸지 않는다.
 */
export class ModelGateway {
  private readonly provider: ModelProvider;
  private readonly price: Price | undefined;

  constructor(provider: ModelProvider, price?: Price) {
    this.provider = provider;
    this.price = price;
  }

  get status() {
    return { mode: this.provider.mode, provider: this.provider.id, model: this.provider.model };
  }

  async run<T>(call: ModelCall<T>): Promise<ModelReply<T>> {
    const started = performance.now();
    const usage = { input: 0, output: 0, metered: false };
    let messages = call.messages;
    let best: { data: T; model: string; problem: string | null } | null = null;
    let attempt = 0;

    while (attempt < MAX_ATTEMPTS) {
      attempt++;
      if (call.signal?.aborted) throw new ModelError('cancelled', ERROR_TEXT.cancelled);
      const result = await this.provider.complete({
        task: call.task,
        system: call.system,
        messages,
        schema: call.schema,
        effort: call.effort,
        maxTokens: call.maxTokens ?? 16000,
        context: call.context,
        attempt,
        ...(call.signal ? { signal: call.signal } : {}),
      });
      usage.input += result.inputTokens ?? 0;
      usage.output += result.outputTokens ?? 0;
      usage.metered ||= result.inputTokens !== undefined;

      const parsed = parseJson(result.output);
      const checked = call.schema.safeParse(parsed);
      let problem: string | null;
      if (checked.success) {
        problem = call.review?.(checked.data) ?? null;
        best = { data: checked.data, model: result.model, problem };
        if (!problem) break;
      } else {
        problem = parsed === undefined ? 'JSON으로 읽을 수 없다. 글 안의 큰따옴표는 \\" 로 적거나 작은따옴표로 바꿔라.' : `JSON 칸이 맞지 않는다. ${z.prettifyError(checked.error).slice(0, 400)}`;
      }
      const submitted = typeof result.output === 'string' ? result.output : JSON.stringify(result.output);
      messages = [
        ...call.messages,
        { role: 'assistant', content: submitted || '(빈 답)' },
        { role: 'user', content: `방금 낸 답은 접수되지 않았다. 사유: ${problem}\n사유를 고쳐 JSON 전체를 다시 내라.` },
      ];
    }

    if (!best) throw new ModelError('invalid_output', ERROR_TEXT.invalid_output);
    const { price } = this;
    return {
      data: best.data,
      unresolved: best.problem,
      provenance: {
        mode: this.provider.mode,
        provider: this.provider.id,
        model: best.model,
        at: new Date().toISOString(),
        latencyMs: Math.round(performance.now() - started),
        attempts: attempt,
        ...(usage.metered ? { inputTokens: usage.input, outputTokens: usage.output } : {}),
        ...(usage.metered && price ? { costUsd: (usage.input * price.input + usage.output * price.output) / 1e6 } : {}),
      },
    };
  }
}
