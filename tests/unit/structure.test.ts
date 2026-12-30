import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => `${folder}/${f}`);
const imports = (file: string) => [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*\(?'([^']+)'/g)].map((m) => m[1]!);
/** folder 안의 파일이 allowed 가 아닌 것을 가져다 쓰는 곳 */
const strays = (folder: string, allowed: RegExp) => files(folder).flatMap((file) => imports(file).flatMap((from) => (allowed.test(from) ? [] : [`${file} → ${from}`])));

describe('코드 구조', () => {
  it('[T-DEV-01] 지시서가 정한 기술만 쓴다. 게임 엔진이나 화면 도구를 넣지 않는다', () => {
    const { dependencies, devDependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as Record<string, Record<string, string>>;
    // 뒤의 셋은 각각 IndexedDB 를 여는 도구, 응답 형식 검사, TypeScript 실행기다
    expect(Object.keys(dependencies!).sort()).toEqual(['@anthropic-ai/sdk', '@fastify/rate-limit', '@fastify/static', 'fastify', 'idb', 'react', 'react-dom', 'tsx', 'zod']);
    for (const name of ['typescript', 'vite', 'vitest', '@playwright/test']) expect(devDependencies).toHaveProperty([name]);
  });

  it('[T-DEV-02] 열 개 모듈이 따로 있고, 화면은 LLM 을 직접 부르지 않으며, 규칙은 화면과 서버를 모른다', () => {
    const modules = ['PersonaService', 'TrainingService', 'PersonaFingerprintEngine', 'SignatureGenerator', 'BattleOrchestrator', 'BattleModeEngine', 'BattleJudge', 'ModelGateway', 'ResultService', 'SaveService'];
    for (const name of modules) {
      const file = [`src/core/${name}.ts`, `src/client/${name}.ts`].find((f) => existsSync(f));
      expect(file, name).toBeDefined();
      expect(readFileSync(file!, 'utf8')).toMatch(new RegExp(`export (?:class|const) ${name}\\b`));
    }
    expect(strays('src/core', /^(\.{1,2}\/(?!.*(client|server))|zod$)/)).toEqual([]);
    expect(strays('src/server', /^(\.{1,2}\/(?!.*client)|zod$|node:|fastify$|@fastify\/|@anthropic-ai\/sdk(\/|$))/)).toEqual([]);
    expect(strays('src/client', /^(\.{1,2}\/(?!.*server)|zod$|idb$|react$|react-dom\/client$)/)).toEqual([]);
    const engineRoom = /(ModelGateway|prompts|engine|mock\/|BattleOrchestrator|BattleJudge|SignatureGenerator|PageEngine|HttpEngine)$/;
    for (const folder of ['src/client/pages', 'src/client/components']) expect(files(folder).flatMap(imports).filter((from) => engineRoom.test(from))).toEqual([]);
  });

  it('[T-DEV-03] 요구사항 표와 코드, 테스트가 서로 맞는다', () => {
    const { status, stderr } = spawnSync('npx', ['tsx', 'scripts/check-traceability.ts'], { encoding: 'utf8' });
    expect(stderr).toBe('');
    expect(status).toBe(0);
  });
});
