import type { VerdictDraft } from '../BattleJudge';
import type { TurnDraft } from '../BattleModeEngine';
import type { JudgeInput, TurnInput } from '../prompts';
import type { Rng } from '../random';
import { otherSide, ResultService } from '../ResultService';
import { josa, topicWords, toLevel } from '../text';
import { CRITERION_KEYS, type Criterion, type Side } from '../types';
import { fill } from './habits';
import { catchableIn, LINES, type Beat } from './lines';
import { habitOfCard, levelOfCard, wordOfTopic } from './signature';

const quote = (word: string) => `‘${word}’`;

export function mockTurn(input: TurnInput, random: Rng): TurnDraft {
  const { mode, topic, side, slot, items, turns } = input;
  const me = input[side];
  const rival = input[otherSide(side)];
  const beat: Beat = slot.opening ? 'open' : slot.round === 1 ? 'reply' : slot.round === 2 ? 'push' : 'last';
  const t = wordOfTopic(topic);
  const heard = turns.at(-1);
  const e = heard ? (catchableIn(heard.move) ?? topicWords([heard.speech]).find(({ word }) => !topic.includes(word))?.word ?? heard.move) : t;
  const m = heard?.move ?? t;
  const vars = { t, e, E: quote(e), i: items[side].name, o: rival.name, m, M: quote(m) };
  const options = random.shuffle(LINES[habitOfCard(me).id][mode][beat]);
  const [move, speech, action] = options.find(([name]) => !turns.some((turn) => turn.move === name)) ?? options[0]!;
  return { hook: e, move, speech: toLevel(fill(speech, vars), levelOfCard(me)), action: fill(action, vars) };
}

/* ---------- 심판 ---------- */

/** {x} 점수가 높은 쪽, {y} 낮은 쪽, {MX} 높은 쪽의 수, {W} 되받은 낱말, {IX} 높은 쪽의 지참물 */
const REASONS: Record<Criterion, string[]> = {
  persona: ['{x:은/는} 이름을 가려도 알아볼 수 있었습니다. {y:은/는} 두 번째 마디에서 알아보았습니다.', '두 선수 모두 평소대로였습니다. {x} 쪽이 더 평소대로였습니다.'],
  creativity: ['{MX}, 접수대에 분류할 칸이 없어 새로 만들었습니다.', '{IX}의 쓰임새는 두 번 읽었습니다. 두 번째가 더 이상했습니다.'],
  response: ['{x:은/는} 상대가 꺼낸 {W:을/를} 놓치지 않고 받았습니다.', '{y} 쪽은 준비한 말이 앞섰고, {x} 쪽은 앞사람의 말을 끝까지 들었습니다.'],
  humor: ['{MX} 대목을 받아 적다가 기록이 한 번 멈췄습니다.', '{x:은/는} 웃기려는 기색이 없었습니다. 그 점이 문제였습니다.'],
  surprise: ['{MX} 다음에 올 말을 짐작해 보았으나 빗나갔습니다.', '{y} 쪽은 한 번쯤 짐작이 갔고, {x} 쪽은 끝내 짐작이 가지 않았습니다.'],
  topic: ['{x:은/는} 멀리 갔다가도 {t} 쪽으로 돌아왔습니다. {y:은/는} 아직 돌아오는 중입니다.', '두 선수 모두 {t:을/를} 풀지는 않았습니다. {x} 쪽은 적어도 쳐다보기는 했습니다.'],
};
/** 점수가 같을 때 */
const EVEN: Record<Criterion, string> = {
  persona: '두 선수 모두 이름을 가려도 알아볼 수 있었습니다.',
  creativity: '두 지참물 모두 분류할 칸이 없어 접수대에 새 칸을 만들었습니다.',
  response: '서로 남의 말을 듣고 있었습니다. 대회에서는 드문 일입니다.',
  humor: '받아 적던 기록이 양쪽에서 한 번씩 멈췄습니다.',
  surprise: '다음에 올 말을 두 번 짐작해 보았고 두 번 다 빗나갔습니다.',
  topic: '두 선수 모두 {t:을/를} 풀지는 않았습니다. 그래도 쳐다보기는 했습니다.',
};
const COMMENTS = [
  '{t} 문제는 풀리지 않았습니다. 다만 {IX}의 쓰임새는 모두가 이해했습니다.',
  '어느 쪽도 {t:을/를} 해결하지 않았고, 아무도 해결을 요구하지 않았습니다. 속기록은 그대로 보관합니다.',
  '{MX} 이후로 대회장이 조용해졌습니다. 감동한 것인지 생각하는 것인지는 확인하지 못했습니다.',
];

/** 되받은 낱말과 지참물 사용을 보고 점수를 어림한다. 재미를 판단하는 것이 아니다. */
export function mockVerdict(input: JudgeInput, random: Rng): VerdictDraft {
  const { a, b, items, topic, turns, first } = input;
  const t = wordOfTopic(topic);
  const tallies = [1, 2, 3].map((round) => ResultService.tally(round, turns, { topic, a, b, items }));
  const caught = (side: Side) => tallies.flatMap((tally) => tally[side].echoed);
  const base = (side: Side) => 5 + Math.min(1, caught(side).length / 3) + tallies.filter((tally) => tally[side].usedItem).length / 3;
  const movesOf = (side: Side) => turns.filter((turn) => turn.side === side);
  const say = (template: string, high: Side) => {
    const low = otherSide(high);
    const word = caught(high)[0] ?? movesOf(high).at(-1)?.hook ?? t;
    return fill(template, { x: input[high].name, y: input[low].name, MX: quote(random.pick(movesOf(high)).move), W: quote(word), IX: quote(items[high].name), t });
  };
  const second = otherSide(first);
  const scores = {} as VerdictDraft['scores'];
  for (const key of CRITERION_KEYS) {
    const point = (side: Side) => Math.min(9, Math.round(base(side) + random.next() * 2.4 - 0.7));
    const [x, y] = [point(first), point(second)];
    scores[key] = { first: x, second: y, reason: x === y ? fill(EVEN[key], { t }) : say(random.pick(REASONS[key]), x > y ? first : second) };
  }
  const lineAt = (side: Side, round: number) => turns.findIndex((turn) => turn.side === side && turn.round === round) + 1;
  const [funny, odd] = random.shuffle<Side>(['a', 'b']);
  return {
    scores,
    rounds: [1, 2, 3].map((round) => {
      const [opening, answer] = turns.filter((turn) => turn.round === round);
      return { round, edge: random.pick(['first', 'second', 'even'] as const), note: `${josa(quote(opening!.move), '이/가')} 나왔고 ${josa(quote(answer!.move), '으로/로')} 받았습니다.` };
    }),
    comment: say(random.pick(COMMENTS), funny!),
    bestLine: { line: lineAt(funny!, random.pick([2, 3])), why: '아무 표정 없이 끝까지 말했습니다.' },
    bestMove: { line: lineAt(odd!, 3), why: '말리는 사람이 없었습니다.' },
  };
}
