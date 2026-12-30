import { ERROR_TEXT, ModelError, type ModelProvider, type ProviderRequest, type ProviderResult, type Task } from '../ModelGateway';
import { rng, type Rng } from '../random';
import { mockProfile, mockReply } from './persona';
import { mockManifest, mockSignature } from './signature';

/** 재료를 받아 결과를 조립한다. 같은 재료면 같은 결과가 나온다. */
export type MockHandler = (context: never, random: Rng, attempt: number) => unknown;

export const MOCK_HANDLERS: Partial<Record<Task, MockHandler>> = {
  'training.reply': mockReply,
  'persona.profile': mockProfile,
  'signature.create': mockSignature,
  'signature.manifest': mockManifest,
};

/**
 * LLM 없이 화면과 흐름을 확인하기 위한 대역.
 * 미리 써 둔 문장 조각을 대화 집계에 맞춰 조립할 뿐, AI 가 생성한 결과가 아니다.
 */
export class MockProvider implements ModelProvider {
  readonly id = 'mock';
  readonly mode = 'mock';
  readonly model = '문장 조립기';
  private readonly handlers: Partial<Record<Task, MockHandler>>;

  constructor(handlers = MOCK_HANDLERS) {
    this.handlers = handlers;
  }

  async complete(request: ProviderRequest): Promise<ProviderResult> {
    const handler = this.handlers[request.task];
    if (!handler) throw new ModelError('unavailable', ERROR_TEXT.unavailable);
    const seed = `${request.task}|${request.attempt}|${JSON.stringify(request.context)}`;
    return { output: handler(request.context as never, rng(seed), request.attempt), model: this.model };
  }
}
