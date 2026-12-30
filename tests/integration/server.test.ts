import { describe, expect, it } from 'vitest';
import { CoreEngine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { buildApp } from '../../src/server/app';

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
});
