import { describe, expect, it } from 'vitest';
import { wrap } from '../../src/client/picture';
import { EXHIBITIONS } from '../../src/core/exhibition';
import { ResultService } from '../../src/core/ResultService';
import { SAMPLES } from '../../src/core/samples';
import { sceneOf, sceneText, signatureScene } from '../../src/core/share';
import { ORIGIN_NOTE, type BattleRecord, type Provenance } from '../../src/core/types';

const show = EXHIBITIONS[0]!;
/** 예시 경기의 글을 빌려 출처만 바꾼 기록 */
const written = (mode: Provenance['mode'], id: string): BattleRecord => {
  const provenance: Provenance = { mode, provider: 'x', model: `${mode}-model`, at: '', latencyMs: 0, attempts: 1 };
  return {
    ...show,
    id,
    items: { a: { ...show.items.a!, provenance }, b: { ...show.items.b!, provenance } },
    turns: show.turns.map((t) => ({ ...t, provenance })),
    verdict: { ...show.verdict!, provenance },
  };
};

describe('사람의 반응', () => {
  it('[T-RES-01] 도장, 투표, 후기는 누르면 남고 다시 누르면 지워지며, 심판 판정을 바꾸지 않는다', () => {
    const { react, vote, answer } = ResultService;
    const turn = show.turns[1]!.id;
    let record = react(react(react(show, turn, 'laugh'), turn, 'share'), 'item-b', 'wow');
    expect(record.reactions).toEqual({ [turn]: ['laugh', 'share'], 'item-b': ['wow'] });
    record = react(react(record, turn, 'laugh'), 'item-b', 'wow');
    expect(record.reactions).toEqual({ [turn]: ['share'] });

    record = answer(answer(vote(record, 'a'), 'interest', 'yes'), 'interest', 'unsure');
    expect(record).toMatchObject({ vote: 'a', survey: { interest: 'unsure' } });
    expect(vote(record, 'b').vote).toBe('b');
    expect(vote(record, 'a')).not.toHaveProperty('vote');

    // 심판은 밥부터(b)의 손을 들었고, 내 표가 조과장봇(a)에게 가도 그대로다
    expect(record.verdict).toEqual(show.verdict);
    expect(show.reactions).toEqual({});
  });

  it('[T-RES-02] 실제 AI, Mock, 제작진 예시에 대한 반응을 따로 모은다', () => {
    const { react, vote, answer, report } = ResultService;
    const live = answer(vote(react(written('live', 'l1'), 'item-a', 'laugh'), 'b'), 'again', 'yes');
    const cut: BattleRecord = { ...written('live', 'l2'), turns: written('live', 'l2').turns.slice(0, 2), verdict: null, status: 'stopped' };
    const mock = vote(react(react(written('mock', 'm1'), 'item-a', 'laugh'), 'item-b', 'dull'), 'a');
    const untouched: BattleRecord = { ...written('live', 'l3'), items: {}, turns: [], verdict: null };
    const all = report([live, cut, mock, show, untouched]);
    expect(all.live).toMatchObject({ battles: 2, finished: 1, reactions: { laugh: 1, dull: 0 }, votes: { total: 1, judged: 1, same: 1 } });
    expect(all.live.survey.again).toEqual({ yes: 1, unsure: 0, no: 0 });
    expect(all.mock).toMatchObject({ battles: 1, reactions: { laugh: 1, dull: 1 }, votes: { total: 1, judged: 1, same: 0 } });
    expect(all.handmade).toMatchObject({ battles: 1, reactions: { laugh: 0 }, votes: { total: 0 } });
  });

  it('[T-RES-03] 평가 파일에는 이름, 주제, 대사가 들어가지 않고, 다시 붙은 짝은 번호로 알 수 있다', () => {
    const { react, evaluation } = ResultService;
    const record = react(react(written('live', 'l1'), 'item-a', 'share'), show.turns[2]!.id, 'laugh');
    const file = JSON.stringify(evaluation([record]));
    expect(evaluation([record]).battles[0]).toMatchObject({
      origin: 'live',
      models: ['live-model'],
      judge: 'b',
      reactions: [
        { on: '지참물', given: ['share'] },
        { on: '2회전 대사', given: ['laugh'] },
      ],
    });
    for (const text of [record.topic, record.a.name, record.b.name, record.items.a!.name, ...record.turns.flatMap((t) => [t.speech, t.action, t.move])]) expect(file).not.toContain(text);

    const swapped = { ...record, id: 'l2', a: record.b, b: record.a };
    const others = { ...record, id: 'l3', b: SAMPLES.find((s) => ![record.a.id, record.b.id].includes(s.id))! };
    expect(evaluation([record, swapped, others]).battles.map((b) => b.pair)).toEqual([1, 1, 2]);
  });
});

describe('장면 내보내기', () => {
  it('[T-RES-04] 대사는 바로 앞사람의 말과 함께, 누가 쓴 글인지 적어 내보낸다', () => {
    const second = sceneOf(written('mock', 'm1'), show.turns[1]!.id)!;
    expect(second.slips.map((s) => [s.name, s.label, s.lead])).toEqual([
      ['조과장봇', show.turns[0]!.move, false],
      ['밥부터', show.turns[1]!.move, true],
    ]);
    const text = sceneText(second);
    for (const part of [show.topic, show.turns[0]!.speech, show.turns[1]!.speech, show.items.a!.name, show.items.b!.name, ORIGIN_NOTE.mock]) expect(text).toContain(part);

    expect(sceneOf(show, show.turns[0]!.id)!.slips).toHaveLength(1);
    expect(sceneText(sceneOf(show, 'item-b')!)).toContain(show.items.b!.link);
    expect(sceneText(sceneOf(show, 'item-b')!)).toContain(ORIGIN_NOTE.handmade);
    expect(sceneOf({ ...show, items: {} }, 'item-b')).toBeNull();
    expect(sceneOf(show, '없는 줄')).toBeNull();
    expect(sceneText(signatureScene(SAMPLES[1]!))).toContain(SAMPLES[1]!.signature.reason);
  });

  it('[T-RES-05] 그림 속 글은 띄어쓰기에서 줄을 바꾸고, 칸보다 긴 낱말만 자른다', () => {
    const measure = (text: string) => text.length * 10;
    expect(wrap(measure, '거절하면 하나씩 늘어나는 반찬통', 100)).toEqual(['거절하면 하나씩', '늘어나는 반찬통']);
    expect(wrap(measure, '아 가나다라마바사아자차카타파하 끝', 60)).toEqual(['아', '가나다라마바', '사아자차카타', '파하 끝']);
    expect(wrap(measure, '  ', 60)).toEqual([]);
    expect(wrap(measure, '좁다', 1)).toEqual(['좁', '다']);
  });
});
