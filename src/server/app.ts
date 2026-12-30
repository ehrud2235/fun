import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyServerOptions } from 'fastify';
import { existsSync } from 'node:fs';
import { Readable } from 'node:stream';
import { ZodError, z } from 'zod';
import type { Engine } from '../core/engine';
import { ModelError } from '../core/ModelGateway';
import { BattleRequestSchema, ProfileRequestSchema, ReplyRequestSchema, SignatureRequestSchema, type BattleEvent, type ErrorCode } from '../core/types';

const HTTP_STATUS: Record<ErrorCode, number> = {
  auth: 502,
  not_granted: 502,
  rate_limited: 429,
  refused: 422,
  rejected: 422,
  invalid_output: 502,
  unavailable: 503,
  cancelled: 499,
};

const CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "img-src 'self' data: blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

export interface AppOptions {
  engine: Engine;
  /** 빌드한 화면이 있는 폴더. 없으면 API 만 연다. */
  webRoot?: string;
  logger?: FastifyServerOptions['logger'];
  /** 한 사람이 1분에 부를 수 있는 횟수. API 비용이 새는 것을 막는다. */
  requestsPerMinute?: number;
}

/** 보던 사람이 창을 닫으면 LLM 호출도 멈춘다 */
function whileConnected(reply: FastifyReply): AbortSignal {
  const controller = new AbortController();
  reply.raw.on('close', () => {
    if (!reply.raw.writableFinished) controller.abort();
  });
  return controller.signal;
}

/** 대결에서 벌어진 일을 한 줄에 하나씩 적어 보낸다 (NDJSON) */
async function* asLines(events: AsyncIterable<BattleEvent>) {
  for await (const event of events) yield `${JSON.stringify(event)}\n`;
}

/** 서버는 대화를 저장하지도, 로그에 남기지도 않는다. 받은 요청을 엔진에 넘기고 잊는다. */
export async function buildApp(options: AppOptions): Promise<FastifyInstance> {
  const { engine } = options;
  // 브라우저가 미리 열어 둔 연결 때문에 종료가 늦어지지 않게 한다. 끊긴 대결은 이어서 할 수 있다.
  const app = Fastify({ logger: options.logger ?? false, bodyLimit: 2 * 1024 * 1024, forceCloseConnections: true });

  app.addHook('onSend', async (request, reply) => {
    if (request.url.startsWith('/api')) reply.header('cache-control', 'no-store');
    reply.header('content-security-policy', CSP);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'no-referrer');
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ModelError) {
      return reply.code(HTTP_STATUS[error.code]).send({ error: { code: error.code, message: error.message } });
    }
    if (error instanceof ZodError) {
      return reply.code(400).send({ error: { code: 'rejected', message: `요청 형식이 맞지 않습니다. ${z.prettifyError(error)}` } });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) request.log.error(error);
    const message = status === 429 ? '요청이 너무 잦습니다. 1분 뒤에 다시 시도해 주세요.' : status >= 500 ? '서버에서 문제가 생겼습니다.' : '요청을 처리할 수 없습니다.';
    return reply.code(status).send({ error: { code: status === 429 ? 'rate_limited' : 'unavailable', message } });
  });

  await app.register(async (api) => {
    const max = options.requestsPerMinute ?? 60;
    await api.register(rateLimit, { max, timeWindow: '1 minute' });
    api.get('/status', { config: { rateLimit: false } }, () => engine.status());
    api.post('/training/reply', (request, reply) => engine.reply(ReplyRequestSchema.parse(request.body), whileConnected(reply)));
    api.post('/persona/profile', (request, reply) => engine.profile(ProfileRequestSchema.parse(request.body), whileConnected(reply)));
    api.post('/signature', (request, reply) => engine.signature(SignatureRequestSchema.parse(request.body), whileConnected(reply)));
    // 대결 한 판은 LLM 을 아홉 번쯤 부른다
    api.post('/battle', { config: { rateLimit: { max: Math.ceil(max / 10) } } }, (request, reply) => {
      const events = engine.battle(BattleRequestSchema.parse(request.body), whileConnected(reply));
      // 중간 프록시가 모았다가 한꺼번에 보내지 않게 한다
      return reply.header('content-type', 'application/x-ndjson; charset=utf-8').header('x-accel-buffering', 'no').send(Readable.from(asLines(events)));
    });
  }, { prefix: '/api' });

  if (options.webRoot && existsSync(options.webRoot)) await app.register(fastifyStatic, { root: options.webRoot });
  return app;
}
