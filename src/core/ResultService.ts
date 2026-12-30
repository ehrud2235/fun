import { TURN_COUNT } from './BattleModeEngine';
import { echoes, topicWords, words } from './text';
import {
  ANSWERS,
  REACTIONS,
  SURVEY,
  type Answer,
  type BattleEvent,
  type BattleMode,
  type BattleRecord,
  type BattleRequest,
  type FighterCard,
  type Highlight,
  type Manifestation,
  type Origin,
  type Provenance,
  type Reaction,
  type Side,
  type SurveyId,
  type Tally,
  type Turn,
} from './types';

const SIDES: Side[] = ['a', 'b'];
export const otherSide = (side: Side): Side => (side === 'a' ? 'b' : 'a');
const textOf = (turn: Turn) => `${turn.speech} ${turn.action}`;

/** 지참물을 입에 올리거나 손에 들었는지. 이름 전체나 이름 끝의 물건 낱말로 본다. */
function mentions(text: string, item: string, common: readonly string[]): boolean {
  if (text.includes(item)) return true;
  const [head, before] = words(item.replace(/\([^)]*\)/g, '')).reverse();
  return [head, before && before.length > 2 ? before : undefined].some((w) => w !== undefined && w.length > 1 && !common.includes(w) && text.includes(w));
}

/** 상대의 말에서 실제로 되받은 낱말. AI 가 적어 낸 낱말은 양쪽 말에 다 있을 때만 믿는다. */
function caughtWords(turn: Turn, before: Turn, common: readonly string[]): string[] {
  const text = textOf(turn);
  const heard = `${before.move}. ${textOf(before)}`;
  const { hook } = turn;
  const claimed = hook.length > 1 && heard.includes(hook) && text.includes(hook) && !common.some((w) => w.includes(hook)) ? [hook] : [];
  return [...claimed, ...echoes(text, heard, [...common, ...claimed])].slice(0, 3);
}

export interface TallyContext {
  topic: string;
  a: { name: string };
  b: { name: string };
  items: Record<Side, Pick<Manifestation, 'name'>>;
}

/** 사람의 반응을 모은 것 */
export interface Report {
  battles: number;
  finished: number;
  reactions: Record<Reaction, number>;
  survey: Record<SurveyId, Record<Answer, number>>;
  /** 내 투표. judged 는 심판도 승자를 정한 판, same 은 그중 나와 같은 쪽을 고른 판 */
  votes: { total: number; judged: number; same: number };
}

const zero = <K extends string>(keys: Record<K, unknown>) => Object.fromEntries(Object.keys(keys).map((k) => [k, 0])) as Record<K, number>;
const emptyReport = (): Report => ({
  battles: 0,
  finished: 0,
  reactions: zero(REACTIONS),
  survey: Object.fromEntries(Object.keys(SURVEY).map((k) => [k, zero(ANSWERS)])) as Report['survey'],
  votes: { total: 0, judged: 0, same: 0 },
});

/** 대결 기록을 쌓고, 셀 수 있는 것을 센다. LLM 을 부르지 않고 승패도 정하지 않는다. */
export const ResultService = {
  start(input: { id: string; mode: BattleMode; topic: string; a: FighterCard; b: FighterCard; avoid: BattleRequest['avoid']; startedAt: string }): BattleRecord {
    return { ...input, status: 'running', items: {}, turns: [], tallies: [], verdict: null, highlights: [], reactions: {}, survey: {} };
  },

  /** 대결에서 벌어진 일을 기록에 더한다. 같은 일을 두 번 받아도 결과가 같다. */
  apply(record: BattleRecord, event: BattleEvent): BattleRecord {
    switch (event.type) {
      case 'manifest':
        return { ...record, items: { ...record.items, [event.side]: event.item } };
      case 'turn':
        return { ...record, turns: [...record.turns.filter((t) => t.id !== event.turn.id), event.turn] };
      case 'round':
        return { ...record, tallies: [...record.tallies.filter((t) => t.round !== event.tally.round), event.tally] };
      case 'verdict': {
        const { verdictNote: _, ...rest } = record;
        return { ...rest, verdict: event.verdict, ...(event.reason ? { verdictNote: event.reason } : {}) };
      }
      case 'highlights':
        return { ...record, highlights: event.highlights };
      case 'done': {
        const { problem: _, ...rest } = record;
        return { ...rest, status: 'done' };
      }
      case 'error': {
        const { problem: _, ...rest } = record;
        // 사용자가 멈춘 것은 문제가 아니다
        return { ...rest, status: 'stopped', ...(event.code === 'cancelled' ? {} : { problem: { code: event.code, message: event.message } }) };
      }
      case 'pending':
      case 'judging':
        return record;
    }
  },

  /** 기록에서 요청을 만든다. 이미 끝난 부분이 있으면 그다음부터 이어 간다. */
  toRequest({ id, mode, topic, a, b, avoid, items, turns }: BattleRecord): BattleRequest {
    return { id, mode, topic, a, b, avoid, ...(items.a && items.b ? { resume: { a: items.a, b: items.b, turns } } : {}) };
  },

  /** 한 라운드에서 실제로 일어난 일을 센다 */
  tally(round: number, turns: readonly Turn[], { topic, a, b, items }: TallyContext): Tally {
    const common = [...topicWords([topic]).map((t) => t.word), a.name, b.name];
    const count = (side: Side) => {
      const at = turns.findIndex((t) => t.round === round && t.side === side);
      const turn = turns[at];
      const before = turns[at - 1];
      if (!turn) return { echoed: [], usedItem: false, chars: 0 };
      return {
        echoed: before && before.side !== side ? caughtWords(turn, before, common) : [],
        usedItem: mentions(textOf(turn), items[side].name, common),
        chars: turn.speech.length,
      };
    };
    return { round, a: count('a'), b: count('b') };
  },

  /** 심판이 없을 때 사무국이 고르는 장면. 재미를 판단하지 않고, 셀 수 있는 이유로만 고른다. */
  officeHighlights(turns: readonly Turn[], context: TallyContext): Highlight[] {
    if (!turns.length) return [];
    const caught = (turn: Turn) => ResultService.tally(turn.round, turns, context)[turn.side].echoed;
    const spoken = turns.filter((t) => t.speech);
    const line = [...spoken].sort((x, y) => caught(y).length - caught(x).length || x.speech.length - y.speech.length)[0];
    const acted = turns.filter((t) => t.action && t.id !== line?.id);
    const move = acted.findLast((t) => t.side !== line?.side) ?? acted.at(-1);
    const words = line ? caught(line) : [];
    return [
      ...(line ? [{ kind: 'line' as const, turnId: line.id, why: words.length ? `상대의 ${words.map((w) => `‘${w}’`).join(', ')}, 되받은 낱말이 가장 많은 대사` : '가장 짧게 끝낸 대사', by: 'office' as const }] : []),
      ...(move ? [{ kind: 'move' as const, turnId: move.id, why: '마지막에 남긴 행동', by: 'office' as const }] : []),
    ];
  },

  /** 여섯 차례가 모두 끝났는지. 심판은 없어도 된다. */
  complete: (record: BattleRecord): boolean => record.turns.length >= TURN_COUNT,

  /** 이 대결을 쓰느라 부른 LLM 의 기록 */
  provenances: ({ items, turns, verdict }: BattleRecord): Provenance[] => [items.a, items.b, ...turns, verdict].flatMap((x) => x?.provenance ?? []),

  /** 누가 쓴 대결인지. 여러 출처가 섞였으면 가장 약한 것으로 친다. */
  origin(record: BattleRecord): Origin | undefined {
    const modes = ResultService.provenances(record).map((p) => p.mode);
    return (['handmade', 'mock', 'live'] as const).find((mode) => modes.includes(mode));
  },

  /** 이 선수가 지난 대결에 들고 나온 것. 다음 판에서 겹치지 않게 넘긴다. */
  recentItems(battles: readonly BattleRecord[], fighterId: string): string[] {
    const names = battles.flatMap((r) => SIDES.flatMap((side) => (r[side].id === fighterId ? (r.items[side]?.name ?? []) : [])));
    return [...new Set(names)].slice(0, 12);
  },

  /* ---------- 사람의 반응. 심판 판정을 바꾸지 않는다 ---------- */

  /** 도장을 찍거나 지운다. key 는 Turn.id 또는 'item-a', 'item-b' */
  react(record: BattleRecord, key: string, reaction: Reaction): BattleRecord {
    const { [key]: given = [], ...rest } = record.reactions;
    const next = given.includes(reaction) ? given.filter((r) => r !== reaction) : [...given, reaction];
    return { ...record, reactions: next.length ? { ...rest, [key]: next } : rest };
  },

  /** 같은 쪽을 다시 누르면 투표를 거둔다 */
  vote({ vote, ...record }: BattleRecord, side: Side): BattleRecord {
    return vote === side ? record : { ...record, vote: side };
  },

  answer(record: BattleRecord, question: SurveyId, answer: Answer): BattleRecord {
    return { ...record, survey: { ...record.survey, [question]: answer } };
  },

  /** 누가 쓴 대결인지에 따라 따로 모은다. Mock 을 보고 웃은 것은 AI 를 보고 웃은 것이 아니다. */
  report(battles: readonly BattleRecord[]): Record<Origin, Report> {
    const out: Record<Origin, Report> = { live: emptyReport(), mock: emptyReport(), handmade: emptyReport() };
    for (const record of battles) {
      const origin = ResultService.origin(record);
      if (!origin) continue;
      const r = out[origin];
      r.battles++;
      if (ResultService.complete(record)) r.finished++;
      for (const given of Object.values(record.reactions)) for (const reaction of given) r.reactions[reaction]++;
      for (const [question, answer] of Object.entries(record.survey) as [SurveyId, Answer][]) r.survey[question][answer]++;
      if (!record.vote) continue;
      r.votes.total++;
      if (!record.verdict || record.verdict.winner === 'draw') continue;
      r.votes.judged++;
      if (record.verdict.winner === record.vote) r.votes.same++;
    }
    return out;
  },

  /** 평가 파일에 넣을 것. 이름, 주제, 대사는 넣지 않는다. */
  evaluation(battles: readonly BattleRecord[]) {
    // 같은 두 선수가 다시 붙었는지 이름 없이 알 수 있게, 짝마다 번호를 붙인다
    const pairs: string[] = [];
    const pairOf = ({ a, b }: BattleRecord) => {
      const key = [a.id, b.id].sort().join('|');
      if (!pairs.includes(key)) pairs.push(key);
      return pairs.indexOf(key) + 1;
    };
    return {
      service: 'PERSONA CLASH',
      note: '사람이 남긴 반응입니다. origin 이 live 인 것만 실제 AI 대결에 대한 평가입니다.',
      summary: ResultService.report(battles),
      battles: battles.map((record) => ({
        pair: pairOf(record),
        origin: ResultService.origin(record) ?? null,
        models: [...new Set(record.turns.map((t) => t.provenance.model))],
        waits: ResultService.provenances(record).map((p) => ({ seconds: Math.round(p.latencyMs / 100) / 10, attempts: p.attempts })),
        mode: record.mode,
        startedAt: record.startedAt,
        turns: record.turns.length,
        judge: record.verdict?.winner ?? null,
        vote: record.vote ?? null,
        reactions: Object.entries(record.reactions).map(([key, given]) => ({ on: key.startsWith('item-') ? '지참물' : `${record.turns.find((t) => t.id === key)?.round ?? 0}회전 대사`, given })),
        survey: record.survey,
      })),
    };
  },

  sides: SIDES,
};
