import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CoreEngine } from '../src/core/engine';
import { ModelError } from '../src/core/ModelGateway';
import { createProvider, readPrice } from '../src/server/config';
import { CALLS, measure, rehearse, report } from './rehearsal';

/** 실제 LLM 으로 훈련부터 심판까지 한 번 돌리고 보고서를 남긴다 */
const root = fileURLToPath(new URL('..', import.meta.url));
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);

const provider = await createProvider(process.env);
if (provider.mode === 'mock') {
  console.error('실제 LLM 이 연결되어 있지 않아 점검하지 않았습니다. .env 에 키를 적어 주세요. (.env.example 참고)');
  process.exit(1);
}
console.log(`${provider.id} / ${provider.model} 을 ${CALLS}번쯤 부릅니다. 비용이 듭니다.`);
try {
  const run = await rehearse(new CoreEngine(provider, readPrice(process.env)), console.log);
  const path = `${root}reports/live-${run.startedAt.slice(0, 16).replace(/[T:]/g, '-')}.md`;
  mkdirSync(`${root}reports`, { recursive: true });
  writeFileSync(path, report(run));
  console.log(`\n${measure(run).map(([what, value]) => `${what}: ${value}`).join('\n')}\n\n보고서: ${path}`);
} catch (error) {
  if (!(error instanceof ModelError)) throw error;
  console.error(`점검을 끝내지 못했습니다. ${error.message}`);
  process.exitCode = 1;
}
