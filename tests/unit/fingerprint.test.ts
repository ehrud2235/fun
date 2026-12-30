import { describe, expect, it } from 'vitest';
import { PersonaFingerprintEngine } from '../../src/core/PersonaFingerprintEngine';
import type { ChatLine } from '../../src/core/types';

const talk = (...pairs: [string, string][]): ChatLine[] =>
  pairs.flatMap(([user, ai]) => [
    { role: 'user' as const, text: user },
    { role: 'ai' as const, text: ai },
  ]);

const measuring = talk(
  ['라면 물은 얼마나 넣어?', '550ml입니다. 오차는 20ml까지 봐드립니다.'],
  ['라면에 계란은?', '1개입니다. 2개부터는 계란탕입니다.'],
  ['불은 언제 꺼?', '4분 30초입니다. 10초 늦으면 면이 12퍼센트 불어납니다.'],
  ['라면 맛있다', '만족도 87점입니다. 김치를 더하면 91점이 됩니다.'],
);

const recalling = talk(
  ['잠이 안 와', '그때도 그렇게 말했는데…'],
  ['발표가 걱정돼', '지난번 발표도 그랬어… 기억나?'],
  ['그만해', '옛날에도 그만하라고 했지…'],
  ['발표 잘하고 싶어', '예전 발표 때 목소리가 갈라졌잖아… 그때 말이야…'],
);

describe('PersonaFingerprintEngine', () => {
  it('[T-FPR-01] 버릇이 나온 횟수를 실제 문장 수와 함께 센다', () => {
    const f = PersonaFingerprintEngine.analyze(measuring);
    expect(f).toMatchObject({ aiMessages: 4, userMessages: 4, aiSentences: 8, register: 'nida' });
    const number = f.signals[0]!;
    expect(number).toMatchObject({ id: 'number', category: 'solving', total: 8 });
    // 550ml, 20ml, 1개, 2개, 4분, 30초, 10초, 12퍼센트, 87점, 91점
    expect(number.count).toBe(10);
    expect(f.topics[0]).toEqual({ word: '라면', count: 3 });
  });

  it('[T-FPR-02] 서로 다른 대화에서는 다른 특징이 나온다', () => {
    const a = PersonaFingerprintEngine.analyze(measuring);
    const b = PersonaFingerprintEngine.analyze(recalling);
    expect(b.register).toBe('banmal');
    expect(b.signals.map((s) => s.id)).toEqual(expect.arrayContaining(['recall', 'ellipsis']));
    expect(a.signals.map((s) => s.id)).not.toContain('recall');
    expect(b.signals.map((s) => s.id)).not.toContain('number');
    expect(a.topics[0]!.word).not.toBe(b.topics[0]!.word);
  });

  it('[T-FPR-03] 미리 정한 목록에 없는 말버릇도 찾아낸다', () => {
    const lines = talk(['뭐 해', '일단 누워. 그건 내일의 내가 해.'], ['청소해야 하는데', '일단 누워. 먼지는 도망 안 가.'], ['배고파', '일단 누워. 주문은 누워서도 돼.'], ['회사 가기 싫다', '일단 누워. 출근은 서서 하는 사람들 거야.']);
    const f = PersonaFingerprintEngine.analyze(lines);
    expect(f.signals[0]).toMatchObject({ category: 'phrase', word: '일단 누워', count: 4 });
  });

  it('[T-FPR-04] 화제를 버릇으로 착각하지 않고, 한 번 나온 것은 특징으로 치지 않는다', () => {
    const lines = talk(['운동화 살까', '운동화는 내일 사.'], ['운동화 색은', '운동화는 흰색이 낫지.'], ['운동화 끈은', '운동화는 끈이 반이야. 그건 5천원이면 돼.']);
    const ids = PersonaFingerprintEngine.analyze(lines).signals.map((s) => s.id);
    expect(ids.some((id) => id.startsWith('opener:운동화'))).toBe(false);
    expect(ids).not.toContain('number');
  });

  it('[T-FPR-05] 네 번은 주고받아야 프로필을 만들 준비가 된다', () => {
    expect(PersonaFingerprintEngine.readiness(measuring)).toBe(1);
    expect(PersonaFingerprintEngine.readiness(measuring.slice(0, 4))).toBe(0.5);
    expect(PersonaFingerprintEngine.readiness([])).toBe(0);
    expect(PersonaFingerprintEngine.analyze([])).toMatchObject({ register: 'mixed', signals: [], topics: [] });
  });
});
