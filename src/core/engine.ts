import { ModelGateway, type ModelProvider, type Price } from './ModelGateway';
import type { EngineStatus } from './types';

/** 화면이 바라보는 엔진. 서버를 거치든 페이지 안에서 돌든 모양이 같다. */
export interface Engine {
  status(): Promise<EngineStatus>;
}

/** 서비스들을 한데 묶은 실제 엔진. DOM 과 Node 어느 쪽에도 기대지 않는다. */
export class CoreEngine implements Engine {
  private readonly gateway: ModelGateway;

  constructor(provider: ModelProvider, price?: Price) {
    this.gateway = new ModelGateway(provider, price);
  }

  async status(): Promise<EngineStatus> {
    return this.gateway.status;
  }
}
