import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { CALLS, measure, rehearse, report } from '../../scripts/rehearsal';
import { CoreEngine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import type { ProviderRequest } from '../../src/core/ModelGateway';
import { ORIGIN_NOTE } from '../../src/core/types';

describe('실제 LLM 점검 도구', () => {
  it('[T-LLM-18] 훈련부터 심판까지 돌려 재고, Mock 으로 돌린 보고서에는 Mock 이라고 적는다', async () => {
    class Counting extends MockProvider {
      asked = 0;
      override complete(request: ProviderRequest) {
        if (request.attempt === 1) this.asked++;
        return super.complete(request);
      }
    }
    const provider = new Counting();
    const run = await rehearse(new CoreEngine(provider));
    expect(provider.asked).toBe(CALLS);
    expect(run.battles.map((b) => [b.mode, b.status, b.turns.length])).toEqual([
      ['verbal', 'done', 6],
      ['wild', 'done', 6],
    ]);
    const measured = Object.fromEntries(measure(run));
    expect(measured['끝까지 간 대결']).toBe('2개 중 2개');
    // Mock 문장집에는 버릇마다 물건이 둘뿐이라 세 번째가 겹친다. 겹침을 실제로 잡아내는지 본다.
    expect(measured['같은 AI가 다시 만든 지참물 가운데 닮은 짝']).toBe('3개 중 1개');
    const text = report(run);
    expect(text).toContain('# MOCK 점검 보고서');
    expect(text).toContain(ORIGIN_NOTE.mock);
    expect(text).toContain('재미있는지는 알려 주지 않는다');
    for (const { items } of run.trainees) for (const item of items) expect(text).toContain(item.reason);
    for (const battle of run.battles) for (const turn of battle.turns) expect(text).toContain(turn.speech);
  });

  it('[T-LLM-19] 실제 LLM 이 없으면 점검한 척하지 않고 멈춘다', () => {
    const { status, stderr } = spawnSync('npx', ['tsx', 'scripts/live-check.ts'], { encoding: 'utf8', env: { ...process.env, LLM_PROVIDER: 'mock' } });
    expect(status).toBe(1);
    expect(stderr).toContain('점검하지 않았습니다');
  });
});
