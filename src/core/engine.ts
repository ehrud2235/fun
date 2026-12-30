import { ModelGateway, type ModelProvider, type Price } from './ModelGateway';
import { PersonaService } from './PersonaService';
import { SignatureGenerator } from './SignatureGenerator';
import { TrainingService, type Reply } from './TrainingService';
import type { EngineStatus, PersonaProfile, ProfileRequest, ReplyRequest, Signature, SignatureRequest } from './types';

/** 화면이 바라보는 엔진. 서버를 거치든 페이지 안에서 돌든 모양이 같다. */
export interface Engine {
  status(): Promise<EngineStatus>;
  reply(request: ReplyRequest, signal?: AbortSignal): Promise<Reply>;
  profile(request: ProfileRequest, signal?: AbortSignal): Promise<PersonaProfile>;
  signature(request: SignatureRequest, signal?: AbortSignal): Promise<Signature>;
}

/** 서비스들을 한데 묶은 실제 엔진. DOM 과 Node 어느 쪽에도 기대지 않는다. */
export class CoreEngine implements Engine {
  private readonly gateway: ModelGateway;
  private readonly training: TrainingService;
  private readonly personas: PersonaService;
  private readonly signatures: SignatureGenerator;

  constructor(provider: ModelProvider, price?: Price) {
    this.gateway = new ModelGateway(provider, price);
    this.training = new TrainingService(this.gateway);
    this.personas = new PersonaService(this.gateway);
    this.signatures = new SignatureGenerator(this.gateway);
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
}
