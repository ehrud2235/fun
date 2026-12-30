import { BattleJudge } from './BattleJudge';
import { BattleOrchestrator } from './BattleOrchestrator';
import { ModelGateway, type ModelProvider, type Price } from './ModelGateway';
import { PersonaService } from './PersonaService';
import { SignatureGenerator } from './SignatureGenerator';
import { TrainingService, type Reply } from './TrainingService';
import type { BattleEvent, BattleRequest, EngineStatus, PersonaProfile, ProfileRequest, ReplyRequest, Signature, SignatureRequest } from './types';

/** 화면이 바라보는 엔진. 서버를 거치든 페이지 안에서 돌든 모양이 같다. */
export interface Engine {
  status(): Promise<EngineStatus>;
  reply(request: ReplyRequest, signal?: AbortSignal): Promise<Reply>;
  profile(request: ProfileRequest, signal?: AbortSignal): Promise<PersonaProfile>;
  signature(request: SignatureRequest, signal?: AbortSignal): Promise<Signature>;
  /** 벌어지는 대로 하나씩 내보낸다. 실패하면 마지막에 error 가 온다. */
  battle(request: BattleRequest, signal?: AbortSignal): AsyncIterable<BattleEvent>;
}

/** 서비스들을 한데 묶은 실제 엔진. DOM 과 Node 어느 쪽에도 기대지 않는다. */
export class CoreEngine implements Engine {
  private readonly gateway: ModelGateway;
  private readonly training: TrainingService;
  private readonly personas: PersonaService;
  private readonly signatures: SignatureGenerator;
  private readonly battles: BattleOrchestrator;

  constructor(provider: ModelProvider, price?: Price) {
    this.gateway = new ModelGateway(provider, price);
    this.training = new TrainingService(this.gateway);
    this.personas = new PersonaService(this.gateway);
    this.signatures = new SignatureGenerator(this.gateway);
    this.battles = new BattleOrchestrator(this.gateway, this.signatures, new BattleJudge(this.gateway));
  }

  async status(): Promise<EngineStatus> {
    return this.gateway.status;
  }

  reply(request: ReplyRequest, signal?: AbortSignal) {
    return this.training.reply(request, signal);
  }

  profile(request: ProfileRequest, signal?: AbortSignal) {
    return this.personas.profile(request, signal);
  }

  signature(request: SignatureRequest, signal?: AbortSignal) {
    return this.signatures.create(request, signal);
  }

  battle(request: BattleRequest, signal?: AbortSignal) {
    return this.battles.run(request, signal);
  }
}
