import type { Engine } from '../core/engine';
import { ERROR_TEXT, ModelError } from '../core/ModelGateway';
import type { Reply } from '../core/TrainingService';
import type { BattleEvent, BattleRequest, EngineStatus, ErrorCode, PersonaProfile, ProfileRequest, ReplyRequest, Signature, SignatureRequest } from '../core/types';

const LOST = '대결 중에 서버와 연결이 끊겼습니다. 끊긴 곳부터 이어서 할 수 있습니다.';

/** 서버의 /api 를 부르는 엔진. 키도 프롬프트도 이쪽에는 없다. */
export class HttpEngine implements Engine {
  private readonly base: string;

  constructor(base = '/api') {
    this.base = base;
  }

  status(): Promise<EngineStatus> {
    return this.json('/status');
  }

  reply(request: ReplyRequest, signal?: AbortSignal): Promise<Reply> {
    return this.json('/training/reply', request, signal);
  }

  profile(request: ProfileRequest, signal?: AbortSignal): Promise<PersonaProfile> {
    return this.json('/persona/profile', request, signal);
  }

  signature(request: SignatureRequest, signal?: AbortSignal): Promise<Signature> {
    return this.json('/signature', request, signal);
  }

  async *battle(request: BattleRequest, signal?: AbortSignal): AsyncGenerator<BattleEvent> {
    const response = await this.call('/battle', request, signal);
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let rest = '';
    let finished = false;
    try {
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        const lines = (rest + decoder.decode(chunk.value, { stream: true })).split('\n');
        rest = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line) as BattleEvent;
          finished = event.type === 'done' || event.type === 'error';
          yield event;
        }
      }
    } catch (error) {
      if (signal?.aborted) throw new ModelError('cancelled', ERROR_TEXT.cancelled);
      throw new ModelError('unavailable', LOST, { cause: error });
    } finally {
      // 화면이 중간에 그만 듣더라도 연결을 닫아 서버의 LLM 호출을 멈춘다
      void reader.cancel().catch(() => {});
    }
    if (!finished) throw new ModelError('unavailable', LOST);
  }

  private async json<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const response = await this.call(path, body, signal);
    return (await response.json()) as T;
  }

  private async call(path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(this.base + path, {
        ...(body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
        ...(signal ? { signal } : {}),
      });
    } catch (error) {
      if (signal?.aborted) throw new ModelError('cancelled', ERROR_TEXT.cancelled);
      throw new ModelError('unavailable', '서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인해 주세요.', { cause: error });
    }
    if (response.ok) return response;
    const problem = (await response.json().catch(() => null)) as { error?: { code: ErrorCode; message: string } } | null;
    throw new ModelError(problem?.error?.code ?? 'unavailable', problem?.error?.message ?? ERROR_TEXT.unavailable);
  }
}
