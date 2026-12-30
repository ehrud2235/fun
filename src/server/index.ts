import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CoreEngine } from '../core/engine';
import { buildApp } from './app';
import { createProvider, readPrice } from './config';

const root = fileURLToPath(new URL('../..', import.meta.url));
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);

const provider = await createProvider(process.env);
const requestsPerMinute = Number(process.env.REQUESTS_PER_MINUTE) || 60;
const app = await buildApp({ engine: new CoreEngine(provider, readPrice(process.env)), webRoot: `${root}dist`, logger: true, requestsPerMinute });
await app.listen({ host: process.env.HOST || '127.0.0.1', port: Number(process.env.PORT) || 8787 });

app.log.info(provider.mode === 'mock' ? 'MOCK 모드: 실제 AI 가 아니라 문장 조립기로 돌아갑니다.' : `LIVE 모드: ${provider.id} / ${provider.model}`);
