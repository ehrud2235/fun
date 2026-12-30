import type { ModelProvider, ProviderRequest, ProviderResult } from '../src/core/ModelGateway';

type Reply = unknown | ((request: ProviderRequest) => unknown);

export async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const out: T[] = [];
  for await (const item of items) out.push(item);
  return out;
}

/** 정해 준 답을 차례로 내놓는 가짜 LLM. 받은 요청을 기록해 둔다. */
export class ScriptedProvider implements ModelProvider {
  readonly id = 'scripted';
  readonly mode = 'live';
  readonly model = 'scripted-model';
  readonly requests: ProviderRequest[] = [];
  private readonly replies: Reply[];

  constructor(...replies: Reply[]) {
    this.replies = replies;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    this.requests.push(request);
    const next = this.replies.length > 1 ? this.replies.shift() : this.replies[0];
    const output = typeof next === 'function' ? await (next as (r: ProviderRequest) => unknown)(request) : next;
    if (output instanceof Error) throw output;
    return { output, model: this.model, inputTokens: 100, outputTokens: 20 };
  }
}
