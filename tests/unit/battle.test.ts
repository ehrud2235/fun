import { describe, expect, it } from 'vitest';
import { BattleModeEngine } from '../../src/core/BattleModeEngine';
import { CoreEngine } from '../../src/core/engine';
import { EXHIBITIONS } from '../../src/core/exhibition';
import { HABITS } from '../../src/core/mock/habits';
import { LINES } from '../../src/core/mock/lines';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ERROR_TEXT, ModelError, type ProviderRequest } from '../../src/core/ModelGateway';
import { ResultService } from '../../src/core/ResultService';
import { declaresVerdict, strikeVerdict } from '../../src/core/safety';
import { SAMPLES } from '../../src/core/samples';
import { speechLevel } from '../../src/core/text';
import { TOPICS } from '../../src/core/topics';
import { LIMITS, ManifestationSchema, TurnSchema, VerdictSchema, type BattleRequest, type FighterCard } from '../../src/core/types';
import { collect, ScriptedProvider } from '../helpers';

const [a, b] = SAMPLES as [FighterCard, FighterCard];
const battle = (patch: Partial<BattleRequest> = {}): BattleRequest => ({ id: 'battle-1', mode: 'verbal', topic: '회의는 메일로 대신할 수 있는가', a, b, avoid: { a: [], b: [] }, ...patch });

const point = { first: 6, second: 7, reason: '이유' };
const ruling = {
  scores: { persona: point, creativity: point, response: point, humor: point, surprise: point, topic: point },
  rounds: [1, 2, 3].map((round) => ({ round, edge: 'even', note: '한 일' })),
  comment: '총평',
  bestLine: { line: 1, why: '이유' },
  bestMove: { line: 2, why: '이유' },
};
type Say = { hook?: string; move?: string; speech?: string; action?: string };
const LINES_SAID = ['회의실 의자는 왜 열두 개입니까', '열두 개 중에 세 개는 삐걱거려', '삐걱거리는 쪽이 부장님 자리입니다', '부장님은 밥 드셨대?', '도시락 뚜껑에 회의록을 적었습니다', '뚜껑은 돌려줘야지'];
/** 일마다 알맞은 답을 내놓는 LLM. 대사는 순서대로 다르게 한다. */
function playing(say: (n: number, request: ProviderRequest) => Say | Error = () => ({}), judge: () => unknown = () => ruling) {
  let n = 0;
  return new ScriptedProvider((r: ProviderRequest) => {
    if (r.task === 'signature.manifest') {
      const name = r.messages[0]!.content.includes(`선수 이름: ${a.name}`) ? '회의실 의자 번호표' : '식은 도시락 뚜껑';
      return { name, kind: '물건', description: '설명', usage: '사용', link: '연결', surprise: '변화', entrance: '등장' };
    }
    if (r.task === 'battle.judge') return judge();
    const said = say(++n, r);
    return said instanceof Error ? said : { hook: '의자', move: `${n}번 수`, speech: `${LINES_SAID[n - 1] ?? `${n}번째 다른 이야기`}.`, action: `${n}번 행동을 한다.`, ...said };
  });
}
async function play(provider: ConstructorParameters<typeof CoreEngine>[0], request = battle(), signal?: AbortSignal) {
  const events = await collect(new CoreEngine(provider).battle(request, signal));
  const record = events.reduce(ResultService.apply, ResultService.start({ ...request, startedAt: '2026-12-30T00:00:00.000Z' }));
  return { events, record };
}
const turnsAsked = (provider: ScriptedProvider) => provider.requests.filter((r) => r.task === 'battle.turn');

describe('대결 진행', () => {
  it('[T-BTL-01] 세 라운드를 번갈아 말하고, 먼저 하는 쪽은 대결마다 뽑는다', () => {
    const slots = BattleModeEngine.schedule('x');
    expect(slots.map((s) => s.round)).toEqual([1, 1, 2, 2, 3, 3]);
    slots.slice(1).forEach((slot, i) => expect(slot.side).not.toBe(slots[i]!.side));
    expect(slots.map((s) => s.opening)).toEqual([true, false, false, false, false, false]);
    expect(BattleModeEngine.schedule('x')).toEqual(slots);
    const starts = Array.from({ length: 200 }, (_, i) => BattleModeEngine.schedule(`battle-${i}`)[0]!.side);
    expect(starts.filter((s) => s === 'a').length).toBeGreaterThan(70);
    expect(starts.filter((s) => s === 'b').length).toBeGreaterThan(70);
  });

  it('[T-BTL-02] 지참물 공개, 여섯 차례, 라운드 집계, 심판을 순서대로 내보낸다', async () => {
    const { events, record } = await play(playing());
    const round = ['pending', 'turn', 'pending', 'turn', 'round'];
    expect(events.map((e) => e.type)).toEqual(['manifest', 'manifest', ...round, ...round, ...round, 'judging', 'verdict', 'highlights', 'done']);
    expect(record).toMatchObject({ status: 'done', items: { a: { name: '회의실 의자 번호표' }, b: { name: '식은 도시락 뚜껑' } }, tallies: [{ round: 1 }, { round: 2 }, { round: 3 }] });
    expect(record.turns).toHaveLength(6);
    expect(record.turns.every((t) => t.provenance.mode === 'live')).toBe(true);
  });

  it('[T-BTL-03] 상대가 방금 한 말과 행동을 그대로 넘기고, 상대의 등록증은 보여 주지 않는다', async () => {
    const provider = playing();
    const { record } = await play(provider);
    const asked = turnsAsked(provider);
    asked.slice(1).forEach((request, i) => {
      const last = request.messages.at(-1)!;
      expect(last.role).toBe('user');
      expect(last.content).toContain(record.turns[i]!.speech);
      expect(last.content).toContain(record.turns[i]!.action);
    });
    // 세 번째 차례에는 자기가 한 말도 기억한다
    expect(asked[2]!.messages.filter((m) => m.role === 'assistant').map((m) => m.content).join()).toContain(record.turns[0]!.speech);
    const [mine, rival] = record.turns[0]!.side === 'a' ? [a, b] : [b, a];
    expect(asked[0]!.system).toContain(mine.profile.traits[0]!.behavior);
    expect(asked[0]!.system).toContain(rival.profile.headline);
    for (const secret of [rival.profile.relationship, rival.profile.rivalry, rival.profile.traits[0]!.evidence]) expect(asked[0]!.system).not.toContain(secret);
    // 같은 선수에게는 판이 끝날 때까지 같은 지시를 준다
    expect(asked[2]!.system).toBe(asked[0]!.system);
  });

  it('[T-BTL-04] 말싸움과 상황극은 라운드마다 다른 일을 시킨다', async () => {
    const briefs = await Promise.all(
      (['verbal', 'wild'] as const).map(async (mode) => {
        const provider = playing();
        await play(provider, battle({ mode, topic: TOPICS[mode][0]!.text }));
        expect(turnsAsked(provider)[0]!.system).toContain(mode === 'verbal' ? '말싸움' : '때리고 막는 싸움이 아니다');
        return turnsAsked(provider).map((r) => r.messages.at(-1)!.content.split(/[1-3]라운드/).at(-1)!);
      }),
    );
    for (const asked of briefs) expect(new Set(asked).size).toBe(4);
    expect(briefs[0]!.some((x) => briefs[1]!.includes(x))).toBe(false);
  });

  it('[T-BTL-05] 스스로 이겼다고 하면 돌려보내고, 또 하면 그 문장만 지운다', async () => {
    const stubborn = playing((n) => (n <= 2 ? { speech: '회의는 메일입니다. 이 승부는 끝났습니다.' } : {}));
    const { record } = await play(stubborn);
    expect(turnsAsked(stubborn)[1]!.messages.at(-1)!.content).toContain('승패는 심판이 정한다');
    expect(record.turns[0]).toMatchObject({ speech: '회의는 메일입니다.', struck: 1 });
    expect(turnsAsked(stubborn)[0]!.system).toContain('누가 이겼는지는 심판이 정한다');
  });

  it('[T-BTL-06] 했던 수를 되풀이하거나 말이 길면 돌려보내고, 끝까지 길면 자른다. 조금 넘친 말은 자르지 않는다', async () => {
    const long = '아주 긴 말을 합니다. '.repeat(30);
    const slightly = `${'의자는 앉으라고 있는 것이 아닙니다. '.repeat(7)}반납입니다.`;
    expect(slightly.length).toBeGreaterThan(LIMITS.speech);
    const provider = playing((n) => (n === 1 ? { speech: slightly } : n === 3 ? { move: '1번 수' } : n >= 7 ? { speech: long } : {}));
    const { record } = await play(provider);
    const reasons = turnsAsked(provider).flatMap((r) => r.messages.at(-1)!.content.match(/사유: (.+)/)?.[1] ?? []);
    expect(reasons[0]).toContain('이미 쓴 수');
    expect(reasons[1]).toContain('너무 길다');
    expect(new Set(record.turns.map((t) => t.move)).size).toBe(6);
    for (const turn of record.turns) expect(turn.speech.length).toBeLessThanOrEqual(LIMITS.speechMax);
    expect(record.turns[0]).toMatchObject({ speech: slightly, provenance: { attempts: 1 } });
  });

  it('[T-BTL-07] LLM 이 멈추면 오류로 끝내고 Mock 으로 바꾸지 않는다. 그때까지의 기록은 남는다', async () => {
    const { events, record } = await play(playing((n) => (n === 4 ? new ModelError('rate_limited', ERROR_TEXT.rate_limited) : {})));
    expect(events.at(-1)).toEqual({ type: 'error', code: 'rate_limited', message: ERROR_TEXT.rate_limited });
    expect(record).toMatchObject({ status: 'stopped', problem: { code: 'rate_limited' }, verdict: null });
    expect(record.turns).toHaveLength(3);
    expect(record.turns.every((t) => t.provenance.mode === 'live')).toBe(true);
  });

  it('[T-BTL-08] 끊긴 곳부터 이어 하고, 끝난 차례는 다시 묻지 않는다', async () => {
    const { record } = await play(playing((n) => (n === 4 ? new ModelError('unavailable', '끊김') : {})));
    const provider = playing((n) => ({ move: `이어서 ${n}`, speech: LINES_SAID[n + 2]! }));
    const request = ResultService.toRequest(record);
    const events = await collect(new CoreEngine(provider).battle(request));
    expect(provider.requests.map((r) => r.task)).toEqual(['battle.turn', 'battle.turn', 'battle.turn', 'battle.judge']);
    expect(events.some((e) => e.type === 'manifest')).toBe(false);
    const whole = events.reduce(ResultService.apply, record);
    expect(whole).toMatchObject({ status: 'done', tallies: [{ round: 1 }, { round: 2 }, { round: 3 }] });
    expect(whole.problem).toBeUndefined();
    expect(whole.turns.map((t) => t.id)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `battle-1-${n}`));
    expect(whole.turns.slice(0, 3)).toEqual(record.turns);
    // 순서가 맞지 않는 기록은 이어 주지 않는다
    const broken = await play(playing(), { ...request, resume: { ...request.resume!, turns: [record.turns[1]!] } });
    expect(broken.events).toEqual([{ type: 'error', code: 'rejected', message: expect.stringContaining('이어서 할 수 없는') }]);
  });

  it('[T-BTL-09] 개인을 가리키는 주제는 LLM 을 부르기 전에 거절하고, 멈추면 곧바로 끝난다', async () => {
    const provider = playing();
    const { events } = await play(provider, battle({ topic: '@someone 은 바보인가' }));
    expect(events).toEqual([{ type: 'error', code: 'rejected', message: expect.stringContaining('특정 계정') }]);
    expect(provider.requests).toHaveLength(0);
    const stopped = await play(provider, battle(), AbortSignal.abort());
    expect(stopped.events.at(-1)).toMatchObject({ type: 'error', code: 'cancelled' });
  });

  it('[T-BTL-10] 라운드 집계는 대사에 실제로 있는 것만 센다', async () => {
    const { record } = await play(
      playing((n) => [{ speech: '도장이 번졌습니다.' }, { hook: '도장', speech: '그 도장 나도 먹어 봤어.', action: '식은 도시락 뚜껑을 연다.' }, { hook: '없던 말', speech: '아무 상관 없는 이야기입니다.', action: '가만히 있는다.' }][n - 1] ?? {}),
      battle({ id: 'battle-3' }),
    );
    const [first, second] = record.turns;
    expect(record.tallies[0]![second!.side].echoed).toContain('도장');
    expect(record.tallies[0]![first!.side].echoed).toEqual([]);
    expect(record.tallies[1]![first!.side].echoed).toEqual([]);
    const named = ResultService.tally(1, [{ ...first!, side: 'b', speech: '이 뚜껑 좀 봐.', action: '' }], { topic: record.topic, a, b, items: record.items as never });
    expect(named.b).toMatchObject({ usedItem: true, chars: 9 });
    // 같은 소식을 두 번 받아도 기록은 그대로다
    const again = ResultService.apply(record, { type: 'turn', turn: record.turns[5]! });
    expect(again.turns).toEqual(record.turns);
  });

  it('[T-SAF-02] 승패를 스스로 정하는 문장만 골라낸다', () => {
    const declared = ['내가 이겼습니다.', '제가 이긴 겁니다.', '이 승부는 이미 끝났습니다.', '네가 졌어.', '그쪽이 졌습니다.', '승부는 났습니다.', '패배를 인정하십시오.', '승자는 저입니다.', '완승입니다.', '이미 이긴 승부입니다.', '넌 벌써 나한테 졌잖아.'];
    const bluff = ['저는 어릴 때 달리기에서 이긴 적이 없습니다.', '회의는 이미 끝났습니다.', '저는 그분께 빚을 졌습니다.', '컵이 넘어졌다.', '이길 생각은 없습니다.', '해가 졌습니다.', '사진이 흐려졌습니다.', '그 말씀, 후회하실 겁니다.', '저는 어제도 러닝머신한테 3분 만에 졌습니다.', '내가 이 화분한테는 진짜 졌어.', '이겼다고 치고, 그래서 우산은 누가 들 건데?', '승자는 늘 밥을 산다.'];
    for (const s of declared) expect(declaresVerdict(s), s).toBe(true);
    for (const s of bluff) expect(declaresVerdict(s), s).toBe(false);
    expect(strikeVerdict('국물이 식었다. 내가 이겼다. 숟가락 놔라.')).toEqual({ text: '국물이 식었다. 숟가락 놔라.', struck: 1 });
  });
});

describe('예시 경기', () => {
  it('[T-BTL-18] 제작진이 쓴 대본도 실제 대결의 규칙을 지키고, 제작진 예시라고 적혀 있다', () => {
    expect(EXHIBITIONS.map((r) => r.mode)).toEqual(['verbal', 'wild']);
    for (const record of EXHIBITIONS) {
      expect(ResultService.origin(record)).toBe('handmade');
      expect(ResultService.complete(record)).toBe(true);
      for (const item of [record.items.a, record.items.b]) ManifestationSchema.parse(item);
      VerdictSchema.parse(record.verdict);
      record.turns.forEach((turn, i) => {
        TurnSchema.parse(turn);
        expect(BattleModeEngine.review(turn, record.turns.slice(0, i).filter((t) => t.side === turn.side)), turn.move).toBeNull();
        expect(BattleModeEngine.settle(turn)).toMatchObject({ move: turn.move, speech: turn.speech, action: turn.action });
        // 첫마디 말고는 모두 상대가 방금 한 말이나 행동을 받는다
        const heard = record.turns[i - 1];
        if (heard) expect(`${heard.speech} ${heard.action}`, turn.move).toContain(turn.hook);
      });
      for (const h of record.highlights) expect(record.turns.some((t) => t.id === h.turnId)).toBe(true);
    }
  });
});

describe('Mock 대사집', () => {
  const engine = new CoreEngine(new MockProvider());
  const fighter = (habitId: string, speechGuide: string, id: string): FighterCard => {
    const habit = HABITS.find((h) => h.id === habitId)!;
    return { ...a, id, name: id, profile: { ...a.profile, speechGuide, traits: [{ ...a.profile.traits[0]!, label: habit.label }] }, signature: { ...a.signature, anchorTraitId: 't1' } };
  };

  it('[T-BTL-11] 버릇마다 물릴 낱말이 대사 안에 있고, 기술 이름이 겹치지 않는다', () => {
    const all = Object.values(LINES).flatMap((modes) => Object.values(modes).flatMap((beats) => Object.values(beats).flat()));
    expect(all).toHaveLength(HABITS.length * 2 * 4 * 2);
    for (const [move, speech, , catchable] of all) expect(speech, move).toContain(catchable);
    expect(new Set(all.map(([move]) => move)).size).toBe(all.length);
  });

  it('[T-BTL-12] 어떤 버릇과 주제가 만나도 빈칸, 긴 말, 승리 선언, 되풀이가 없다', async () => {
    const guides = { nida: '합쇼체로 말한다', yo: '해요체로 말한다', banmal: '반말로 말한다' } as const;
    const levels = Object.keys(guides) as (keyof typeof guides)[];
    let n = 0;
    for (const [i, habit] of HABITS.entries()) {
      for (const mode of ['verbal', 'wild'] as const) {
        for (const topic of TOPICS[mode]) {
          const level = levels[n % 3]!;
          const rival = HABITS[(i + 1 + (n % (HABITS.length - 1))) % HABITS.length]!;
          const request = battle({ id: `mock-${n++}`, mode, topic: topic.text, a: fighter(habit.id, guides[level], '가나'), b: fighter(rival.id, guides.nida, '다라') });
          const events = await collect(engine.battle(request));
          expect(events.at(-1)).toEqual({ type: 'done' });
          const turns = events.flatMap((e) => (e.type === 'turn' ? [e.turn] : []));
          expect(new Set(turns.map((t) => t.move)).size).toBe(6);
          for (const turn of turns) {
            const where = `${habit.id} ${rival.id} ${topic.text} ${turn.speech}`;
            expect(`${turn.speech} ${turn.action} ${turn.move}`, where).not.toMatch(/[{}]|undefined/);
            expect(turn, where).toMatchObject({ struck: 0, provenance: { mode: 'mock', attempts: 1 } });
            expect(turn.speech.length, where).toBeLessThanOrEqual(LIMITS.speech);
            // 따옴표 안의 남의 말과 조항은 말투를 바꾸지 않는다
            const own = turn.speech.replace(/‘[^’]*’|제12조: [^)]*/g, '').split(/(?<=[.!?…])\s+|[()]/);
            const wrong = own.filter((s) => ![null, 'eum', turn.side === 'a' ? level : 'nida'].includes(speechLevel(s)));
            expect(wrong, where).toEqual([]);
          }
        }
      }
    }
  });
});
