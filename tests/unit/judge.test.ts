import { describe, expect, it } from 'vitest';
import { BattleJudge, type VerdictDraft } from '../../src/core/BattleJudge';
import { BattleModeEngine } from '../../src/core/BattleModeEngine';
import { CoreEngine } from '../../src/core/engine';
import { ERROR_TEXT, ModelError, ModelGateway, type ProviderRequest } from '../../src/core/ModelGateway';
import { SAMPLES } from '../../src/core/samples';
import { CRITERION_KEYS, type BattleRequest, type Manifestation, type Provenance, type Side, type Turn } from '../../src/core/types';
import { collect, ScriptedProvider } from '../helpers';

const provenance: Provenance = { mode: 'live', provider: 'x', model: 'x', at: '', latencyMs: 0, attempts: 1 };
const item = (name: string): Manifestation => ({ name, kind: '', description: '', usage: '', link: '', surprise: '', entrance: '', provenance });
const items = { a: item('번호표'), b: item('반찬통') };
const request = (id: string): BattleRequest => ({ id, mode: 'verbal', topic: '회의는 메일로 대신할 수 있는가', a: SAMPLES[0]!, b: SAMPLES[1]!, avoid: { a: [], b: [] } });
const turnsFrom = (first: Side): Turn[] =>
  [1, 1, 2, 2, 3, 3].map((round, i) => ({ id: `t${i + 1}`, round, side: (i % 2 === 0) === (first === 'a') ? 'a' : 'b', hook: '', move: `수${i + 1}`, speech: `말 ${i + 1}`, action: `행동 ${i + 1}`, struck: 0, provenance }));
const draft = (patch: Partial<VerdictDraft> = {}): VerdictDraft => ({
  scores: Object.fromEntries(CRITERION_KEYS.map((k, i) => [k, { first: 9, second: 3 + (i % 2), reason: `${k} 이유` }])) as VerdictDraft['scores'],
  rounds: [1, 2, 3].map((round) => ({ round, edge: round === 1 ? 'first' : round === 2 ? 'second' : 'even', note: `${round}라운드` })),
  comment: '총평',
  bestLine: { line: 2, why: '말 이유' },
  bestMove: { line: 5, why: '행동 이유' },
  ...patch,
});
const judge = (...replies: unknown[]) => {
  const provider = new ScriptedProvider(...replies);
  return { provider, judge: new BattleJudge(new ModelGateway(provider)) };
};
const shownFirst = (r: ProviderRequest): Side => (r.messages[0]!.content.match(/\[첫 번째 선수\] (.+)/)![1] === SAMPLES[0]!.name ? 'a' : 'b');

describe('BattleJudge', () => {
  it('[T-JDG-01] 여섯 항목의 점수와 이유를 받고, 합계와 승자는 코드가 계산한다', async () => {
    const { provider, judge: j } = judge({ ...draft(), winner: 'second', totals: { a: 0, b: 60 } });
    const { verdict } = await j.judge(request('j1'), items, turnsFrom('a'));
    const high = shownFirst(provider.requests[0]!);
    const low = high === 'a' ? 'b' : 'a';
    expect(Object.keys(verdict.scores)).toEqual(CRITERION_KEYS);
    for (const key of CRITERION_KEYS) expect(verdict.scores[key].reason).toBe(`${key} 이유`);
    expect(verdict.totals[high]).toBe(54);
    expect(verdict.totals[low]).toBe(21);
    expect(verdict.winner).toBe(high);
    expect(provider.requests[0]!.system).toContain('합계와 승자는 적지 않는다');
  });

  it('[T-JDG-02] 대결마다 보여 주는 순서를 섞고, 점수를 제 주인에게 돌려준다', async () => {
    const orders = new Set<Side>();
    for (const id of ['j1', 'j2', 'j3', 'j4', 'j5', 'j6']) {
      const { provider, judge: j } = judge(draft());
      const { verdict } = await j.judge(request(id), items, turnsFrom('b'));
      const first = shownFirst(provider.requests[0]!);
      orders.add(first);
      expect(verdict.scores.humor[first]).toBe(9);
      expect(verdict.rounds.map((r) => r.edge)).toEqual([first, first === 'a' ? 'b' : 'a', 'even']);
    }
    expect(orders.size).toBe(2);
  });

  it('[T-JDG-03] 점수가 범위를 벗어나거나 없는 줄을 고르면 다시 묻고, 끝내 틀리면 범위에 맞춘다', async () => {
    const odd = draft({ scores: { ...draft().scores, humor: { first: 14, second: 0, reason: '이유' } } });
    const { provider, judge: j } = judge(odd);
    const { verdict } = await j.judge(request('j1'), items, turnsFrom('a'));
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]!.messages.at(-1)!.content).toContain('유머와 표현');
    expect([verdict.scores.humor.a, verdict.scores.humor.b].sort((x, y) => x - y)).toEqual([1, 10]);

    const missing = judge(draft({ bestLine: { line: 9, why: '이유' } }));
    const { highlights } = await missing.judge.judge(request('j1'), items, turnsFrom('a'));
    expect(missing.provider.requests).toHaveLength(2);
    expect(highlights).toEqual([{ kind: 'move', turnId: 't5', why: '행동 이유', by: 'judge' }]);
  });

  it('[T-JDG-04] 점수가 같으면 무승부다', async () => {
    const same = Object.fromEntries(CRITERION_KEYS.map((k) => [k, { first: 6, second: 6, reason: '이유' }])) as VerdictDraft['scores'];
    const { verdict } = await judge(draft({ scores: same })).judge.judge(request('j1'), items, turnsFrom('a'));
    expect(verdict.winner).toBe('draw');
  });

  it('[T-JDG-05] 심판이 없어도 대결은 끝나고, 나중에 심판만 다시 부를 수 있다', async () => {
    const id = 'j1';
    const resume = { a: items.a, b: items.b, turns: turnsFrom(BattleModeEngine.schedule(id)[0]!.side) };
    const run = async (reply: unknown) => {
      const provider = new ScriptedProvider(reply);
      const events = await collect(new CoreEngine(provider).battle({ ...request(id), resume }));
      return { provider, events };
    };
    const without = await run(new ModelError('unavailable', ERROR_TEXT.unavailable));
    expect(without.events.slice(-4)).toEqual([
      { type: 'judging' },
      { type: 'verdict', verdict: null, reason: ERROR_TEXT.unavailable },
      { type: 'highlights', highlights: [expect.objectContaining({ kind: 'line', by: 'office' }), expect.objectContaining({ kind: 'move', by: 'office' })] },
      { type: 'done' },
    ]);
    const later = await run(draft());
    expect(later.provider.requests.map((r) => r.task)).toEqual(['battle.judge']);
    expect(later.events.find((e) => e.type === 'verdict')).toMatchObject({ verdict: { winner: expect.stringMatching(/[ab]/) } });
  });
});
