import Anthropic from '@anthropic-ai/sdk';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ProviderRequest } from '../../src/core/ModelGateway';
import { createProvider, readPrice } from '../../src/server/config';
import { AnthropicProvider, newestOpus } from '../../src/server/providers/AnthropicProvider';
import { OpenAICompatibleProvider } from '../../src/server/providers/OpenAICompatibleProvider';

const request: ProviderRequest = {
  task: 'training.reply',
  system: '규칙',
  messages: [{ role: 'user', content: '안녕' }],
  schema: z.object({ text: z.string() }),
  effort: 'low',
  maxTokens: 16000,
  context: {},
  attempt: 1,
};

let server: Server | undefined;
afterEach(() => server?.close());

/** 실제 서비스 대신 요청을 받아 보는 로컬 서버. 요청 모양만 확인할 수 있다. */
async function stub(reply: (body: any, req: IncomingMessage) => { status?: number; body: unknown }) {
  const seen: { path: string; headers: IncomingMessage['headers']; body: any }[] = [];
  server = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      seen.push({ path: req.url!, headers: req.headers, body });
      const answer = reply(body, req);
      res.writeHead(answer.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((done) => server!.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

const message = (extra: object) => ({
  id: 'msg_1',
  type: 'message',
  role: 'assistant',
  model: 'served-model',
  content: [{ type: 'text', text: '{"text":"반가워"}' }],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 10, cache_read_input_tokens: 90, output_tokens: 7 },
  ...extra,
});

describe('LLM 어댑터 (로컬 대역 서버로 요청 모양만 확인)', () => {
  it('[T-LLM-08] Anthropic 요청에 스키마와 노력 수준을 싣고 사용량을 합산한다', async () => {
    const { url, seen } = await stub(() => ({ body: message({}) }));
    const provider = new AnthropicProvider(new Anthropic({ apiKey: 'test', baseURL: url, maxRetries: 0 }), 'some-model');
    const result = await provider.complete(request);
    expect(result).toEqual({ output: '{"text":"반가워"}', model: 'served-model', inputTokens: 100, outputTokens: 7 });
    expect(seen[0]!.body).toMatchObject({
      model: 'some-model',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: { required: ['text'] } } },
      messages: [{ role: 'user', content: '안녕' }],
    });
    expect(seen[0]!.body).not.toHaveProperty('temperature');
  });

  it('[T-LLM-09] 거절, 잘린 답, 인증 실패, 한도 초과를 구분한다', async () => {
    const cases: [object, number, unknown][] = [
      [message({ stop_reason: 'refusal', content: [], stop_details: { type: 'refusal', category: null, explanation: null } }), 200, { code: 'refused' }],
      [{ type: 'error', error: { type: 'authentication_error', message: 'x' } }, 401, { code: 'auth' }],
      [{ type: 'error', error: { type: 'rate_limit_error', message: 'x' } }, 429, { code: 'rate_limited' }],
      [{ type: 'error', error: { type: 'api_error', message: 'x' } }, 500, { code: 'unavailable' }],
    ];
    for (const [body, status, expected] of cases) {
      const { url } = await stub(() => ({ status, body }));
      const provider = new AnthropicProvider(new Anthropic({ apiKey: 'test', baseURL: url, maxRetries: 0 }), 'm');
      await expect(provider.complete(request)).rejects.toMatchObject(expected as object);
      server!.close();
    }
    const { url } = await stub(() => ({ body: message({ stop_reason: 'schema_enforcement_failed' }) }));
    const provider = new AnthropicProvider(new Anthropic({ apiKey: 'test', baseURL: url, maxRetries: 0 }), 'm');
    expect((await provider.complete(request)).output).toBe('');
  });

  it('[T-LLM-10] 모델을 정하지 않으면 가장 최근 Opus 를 고른다', async () => {
    const { url } = await stub(() => ({
      body: {
        data: [
          { id: 'claude-sonnet-z', created_at: '2027-01-01T00:00:00Z' },
          { id: 'claude-opus-old', created_at: '2025-01-01T00:00:00Z' },
          { id: 'claude-opus-new', created_at: '2026-06-01T00:00:00Z' },
        ],
        has_more: false,
      },
    }));
    expect(await newestOpus(new Anthropic({ apiKey: 'test', baseURL: url }))).toBe('claude-opus-new');
  });

  it('[T-LLM-11] OpenAI 호환 요청을 보내고 오류를 구분한다', async () => {
    const { url, seen } = await stub((body) =>
      body.model === 'busy'
        ? { status: 429, body: {} }
        : { body: { model: 'm-1', choices: [{ message: { content: '{"text":"hi"}' } }], usage: { prompt_tokens: 5, completion_tokens: 2 } } },
    );
    const ok = new OpenAICompatibleProvider({ baseUrl: `${url}/v1/`, model: 'm', key: 'secret' });
    expect(await ok.complete(request)).toEqual({ output: '{"text":"hi"}', model: 'm-1', inputTokens: 5, outputTokens: 2 });
    expect(seen[0]!.path).toBe('/v1/chat/completions');
    expect(seen[0]!.headers.authorization).toBe('Bearer secret');
    expect(seen[0]!.body.messages[0].content).toContain('"required":["text"]');
    await expect(new OpenAICompatibleProvider({ baseUrl: url, model: 'busy' }).complete(request)).rejects.toMatchObject({ code: 'rate_limited' });
  });
});

describe('환경변수로 모델 고르기', () => {
  it('[T-LLM-12] 키가 없으면 mock, 설정이 틀리면 조용히 넘어가지 않고 멈춘다', async () => {
    expect((await createProvider({})).mode).toBe('mock');
    expect((await createProvider({ ANTHROPIC_API_KEY: 'k', LLM_MODEL: 'm' })).id).toBe('anthropic');
    expect((await createProvider({ LLM_PROVIDER: 'mock', ANTHROPIC_API_KEY: 'k' })).mode).toBe('mock');
    expect((await createProvider({ LLM_BASE_URL: 'http://x', LLM_MODEL: 'm' })).id).toBe('openai-compatible');
    await expect(createProvider({ LLM_BASE_URL: 'http://x' })).rejects.toThrow('LLM_MODEL');
    await expect(createProvider({ LLM_PROVIDER: 'gpt' })).rejects.toThrow('알 수 없습니다');
    expect(readPrice({ LLM_PRICE_INPUT: '4', LLM_PRICE_OUTPUT: '20' })).toEqual({ input: 4, output: 20 });
    expect(readPrice({ LLM_PRICE_INPUT: '4' })).toBeUndefined();
  });
});
