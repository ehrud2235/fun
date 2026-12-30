import { describe, expect, it } from 'vitest';
import { CoreEngine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ERROR_TEXT, ModelError } from '../../src/core/ModelGateway';
import { buildApp } from '../../src/server/app';
import { ScriptedProvider } from '../helpers';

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
