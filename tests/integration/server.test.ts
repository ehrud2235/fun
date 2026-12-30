import { afterEach, describe, expect, it } from 'vitest';
import { HttpEngine } from '../../src/client/HttpEngine';
import { CoreEngine, type Engine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ERROR_TEXT, ModelError } from '../../src/core/ModelGateway';
import { SAMPLES } from '../../src/core/samples';
import type { BattleEvent, BattleRequest } from '../../src/core/types';
import { buildApp } from '../../src/server/app';
import { collect, ScriptedProvider } from '../helpers';

const reply = { name: '가', intro: '', directives: [], lines: [{ role: 'user', text: '비밀 이야기인데 라면 먹었어' }] };

const mockApp = (requestsPerMinute?: number) =>
  buildApp({ engine: new CoreEngine(new MockProvider()), ...(requestsPerMinute ? { requestsPerMinute } : {}) });

describe('서버', () => {
  it('[T-LLM-13] 상태 응답은 모드와 모델만 알려 주고 키는 내보내지 않는다', async () => {
    process.env.ANTHROPIC_API_KEY = 'sk-should-never-leak';
    const app = await mockApp();
    const response = await app.inject('/api/status');
    expect(response.json()).toEqual({ mode: 'mock', provider: 'mock', model: '문장 조립기' });
    expect(response.body).not.toContain('sk-should-never-leak');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
    delete process.env.ANTHROPIC_API_KEY;
  });

  it('[T-SRV-01] 훈련 대답과 프로필을 돌려주고, 모양이 틀린 요청은 400 으로 막는다', async () => {
    const app = await mockApp();
    const answer = await app.inject({ method: 'POST', url: '/api/training/reply', payload: reply });
    expect(answer.statusCode).toBe(200);
    expect(answer.json()).toMatchObject({ text: expect.any(String), provenance: { mode: 'mock' } });

    const profile = await app.inject({ method: 'POST', url: '/api/persona/profile', payload: { ...reply, lines: [...reply.lines, { role: 'ai', text: '세 번째입니다.' }] } });
    expect(profile.json()).toMatchObject({ headline: expect.any(String), traits: expect.any(Array), locks: [] });

    const signature = await app.inject({ method: 'POST', url: '/api/signature', payload: { name: '가', profile: profile.json(), topics: [], avoid: [] } });
    expect(signature.json()).toMatchObject({ name: expect.any(String), reason: expect.any(String), provenance: { mode: 'mock' } });

    const broken = await app.inject({ method: 'POST', url: '/api/training/reply', payload: { ...reply, name: '' } });
    expect(broken.statusCode).toBe(400);
    expect(broken.json().error.code).toBe('rejected');
  });

  it('[T-SRV-02] LLM 오류를 종류에 맞는 응답으로 바꾼다', async () => {
    const down = (code: 'auth' | 'rate_limited' | 'refused') => buildApp({ engine: new CoreEngine(new ScriptedProvider(new ModelError(code, ERROR_TEXT[code]))) });
    for (const [code, status] of [['auth', 502], ['rate_limited', 429], ['refused', 422]] as const) {
      const response = await (await down(code)).inject({ method: 'POST', url: '/api/training/reply', payload: reply });
      expect(response.statusCode).toBe(status);
      expect(response.json()).toEqual({ error: { code, message: ERROR_TEXT[code] } });
    }
  });

  it('[T-SRV-03] 대화 내용을 로그에 남기지 않고, 응답이 캐시에 남지 않게 한다', async () => {
    const written: string[] = [];
    const app = await buildApp({ engine: new CoreEngine(new MockProvider()), logger: { stream: { write: (line: string) => void written.push(line) } } });
    const response = await app.inject({ method: 'POST', url: '/api/training/reply', payload: reply });
    const failed = await app.inject({ method: 'POST', url: '/api/training/reply', payload: { ...reply, name: '' } });
    expect([response.statusCode, failed.statusCode]).toEqual([200, 400]);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(written.join('')).toContain('/api/training/reply');
    expect(written.join('')).not.toMatch(/비밀 이야기|라면/);
  });

  it('[T-SRV-04] 너무 자주 부르면 잠시 막는다', async () => {
    const app = await mockApp(2);
    const statuses = [];
    for (let i = 0; i < 3; i++) statuses.push((await app.inject({ method: 'POST', url: '/api/training/reply', payload: reply })).statusCode);
    expect(statuses).toEqual([200, 200, 429]);
  });
});

describe('대결 중계', () => {
  const request: BattleRequest = { id: 'relay', mode: 'wild', topic: '엘리베이터가 11.5층에서 멈췄다', a: SAMPLES[0]!, b: SAMPLES[1]!, avoid: { a: [], b: [] } };
  const running: { close(): Promise<unknown> }[] = [];
  afterEach(async () => {
    await Promise.all(running.splice(0).map((app) => app.close()));
  });
  const relay = async (engine: Engine) => {
    const app = await buildApp({ engine });
    running.push(app);
    return new HttpEngine(`${await app.listen({ port: 0, host: '127.0.0.1' })}/api`);
  };

  it('[T-SRV-05] 벌어지는 대로 한 줄씩 보내고, 받는 쪽은 같은 내용을 되살린다', async () => {
    const engine = new CoreEngine(new MockProvider());
    const app = await buildApp({ engine });
    const response = await app.inject({ method: 'POST', url: '/api/battle', payload: request });
    expect(response.headers['content-type']).toContain('application/x-ndjson');
    const lines = response.body.trimEnd().split('\n').map((line) => JSON.parse(line) as BattleEvent);
    const received = await collect((await relay(engine)).battle(request));
    const shape = (events: BattleEvent[]) => events.map((e) => (e.type === 'turn' ? [e.turn.side, e.turn.speech, e.turn.action] : e.type));
    expect(shape(received)).toEqual(shape(lines));
    expect(received.at(-1)).toEqual({ type: 'done' });

    const broken = await app.inject({ method: 'POST', url: '/api/battle', payload: { ...request, mode: '결투' } });
    expect(broken.statusCode).toBe(400);
  });

  it('[T-SRV-06] 보던 사람이 그만두면 LLM 호출도 멈추고, 중간에 끊기면 이어 할 수 있다고 알린다', async () => {
    let stopped: () => void;
    const aborted = new Promise<void>((resolve) => (stopped = resolve));
    const base = new CoreEngine(new MockProvider());
    const withBattle = (battle: Engine['battle']): Engine => ({ status: () => base.status(), reply: (r) => base.reply(r), profile: (r) => base.profile(r), signature: (r) => base.signature(r), battle });

    const slow = await relay(
      withBattle(async function* (_request, signal) {
        yield { type: 'pending', side: 'a', round: 1 };
        await new Promise<void>((resolve) => signal!.addEventListener('abort', () => resolve()));
        stopped();
      }),
    );
    const controller = new AbortController();
    const watching = (async () => {
      for await (const event of slow.battle(request, controller.signal)) if (event.type === 'pending') controller.abort();
    })();
    await expect(watching).rejects.toMatchObject({ code: 'cancelled' });
    await aborted;

    const cut = await relay(
      withBattle(async function* () {
        yield { type: 'pending', side: 'a', round: 1 };
      }),
    );
    await expect(collect(cut.battle(request))).rejects.toMatchObject({ code: 'unavailable', message: expect.stringContaining('이어서 할 수 있습니다') });
  });
});
