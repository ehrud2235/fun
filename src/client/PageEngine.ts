import { CoreEngine, type Engine } from '../core/engine';
import { MockProvider } from '../core/mock/MockProvider';
import { ERROR_TEXT, ModelError, systemWithSchema, type ModelProvider, type ProviderRequest, type ProviderResult } from '../core/ModelGateway';
import type { BattleRequest, ErrorCode, ProfileRequest, ReplyRequest, SignatureRequest } from '../core/types';
import { pageFeature } from './platform';

/** claude.ai 가 페이지에 열어 주는 Claude 호출 함수. 쓰는 부분만 적었다. */
export type Sample = (
  input: { role: 'user' | 'assistant'; content: string }[],
  options: { cache: false; signal?: AbortSignal },
) => Promise<{ text: string; truncated: boolean; modelTierApplied?: string }>;

const CLOSED: [ErrorCode, string] = ['not_granted', '이 화면에서는 Claude를 쓸 수 없습니다. claude.ai에서 페이지를 새로 열어 주세요.'];
const PROBLEMS: Record<string, [ErrorCode, string?]> = {
  cancelled: ['cancelled'],
  refused: ['refused'],
  rate_limited: ['rate_limited'],
  not_granted: ['not_granted', 'Claude를 쓰도록 허락해야 AI가 대답합니다. 페이지를 새로 열면 다시 물어봅니다.'],
  sampling_disabled: ['not_granted', '이 계정에서는 페이지 안에서 Claude를 쓸 수 없습니다.'],
  session_expired: ['auth', 'claude.ai 로그인이 끝났습니다. 다시 로그인한 뒤에 이어서 해 주세요.'],
  not_declared: CLOSED,
  capability_disabled: CLOSED,
  capability_removed: CLOSED,
};

/** 보는 사람의 Claude 계정으로 부르는 어댑터. API 키가 없고, 비용은 보는 사람의 사용량에서 나간다. */
export class ClaudePageProvider implements ModelProvider {
  readonly id = 'claude-page';
  readonly mode = 'live';
  readonly model = 'claude.ai의 Claude';
  private readonly sample: Sample;

  constructor(sample: Sample) {
    this.sample = sample;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    try {
      // 이 통로에는 system 자리가 없다. 지침을 맨 앞 사용자 차례에 적는다.
      const { text, truncated, modelTierApplied } = await this.sample([{ role: 'user', content: systemWithSchema(request) }, ...request.messages], {
        cache: false,
        ...(request.signal ? { signal: request.signal } : {}),
      });
      return { output: truncated ? '' : text, model: modelTierApplied ? `${this.model} (${modelTierApplied})` : this.model };
    } catch (error) {
      const { code = '', reason } = (error ?? {}) as { code?: string; reason?: string };
      // 아무 말도 쓰지 않은 답은 형식을 못 맞춘 답과 같다. 게이트웨이가 한 번만 다시 묻는다.
      if (code === 'empty_completion') return { output: '', model: this.model };
      if (reason === 'usage_limit') throw new ModelError('rate_limited', 'Claude 사용 한도에 닿았습니다. 한도가 풀리면 이어서 할 수 있습니다.', { cause: error });
      const [known, message] = PROBLEMS[code] ?? ['unavailable'];
      throw new ModelError(known, message ?? ERROR_TEXT[known], { cause: error });
    }
  }
}

/**
 * 서버 없이 페이지 안에서 도는 엔진. claude.ai 체험 페이지에서만 쓴다.
 * Claude 를 부를 수 없는 곳에서 열면 처음부터 MOCK 이다. 부르다가 실패했다고 MOCK 으로 바꾸지는 않는다.
 */
export class PageEngine implements Engine {
  private readonly core = pageFeature<Sample>('sample').then((sample) => new CoreEngine(sample ? new ClaudePageProvider(sample) : new MockProvider()));

  /** Claude 를 쓸 수 있는지 알기까지 몇십 초 걸릴 수 있다. 그사이에도 멈추기가 듣게 한다. */
  private ready(signal?: AbortSignal): Promise<CoreEngine> {
    const stopped = new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(new ModelError('cancelled', ERROR_TEXT.cancelled)), { once: true }));
    return Promise.race([this.core, stopped]);
  }

  async status() {
    return (await this.core).status();
  }
  async reply(request: ReplyRequest, signal?: AbortSignal) {
    return (await this.ready(signal)).reply(request, signal);
  }
  async profile(request: ProfileRequest, signal?: AbortSignal) {
    return (await this.ready(signal)).profile(request, signal);
  }
  async signature(request: SignatureRequest, signal?: AbortSignal) {
    return (await this.ready(signal)).signature(request, signal);
  }
  async *battle(request: BattleRequest, signal?: AbortSignal) {
    yield* (await this.ready(signal)).battle(request, signal);
  }
}
