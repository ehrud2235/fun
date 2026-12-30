import { z } from 'zod';
import type { ModelGateway } from './ModelGateway';
import { JUDGE_SYSTEM, judgeMessages, type JudgeInput } from './prompts';
import { hash } from './random';
import { findDiagnosis } from './safety';
import { clip } from './text';
import { CRITERIA, CRITERION_KEYS, type BattleRequest, type Criterion, type Highlight, type Manifestation, type Side, type Turn, type Verdict } from './types';

const Score = z.object({ first: z.number(), second: z.number(), reason: z.string().min(1) });
const Pick = z.object({ line: z.number(), why: z.string().min(1) });
const VerdictDraft = z.object({
  scores: z.object({ persona: Score, creativity: Score, response: Score, humor: Score, surprise: Score, topic: Score }),
  rounds: z.array(z.object({ round: z.number(), edge: z.enum(['first', 'second', 'even']), note: z.string().min(1) })),
  comment: z.string().min(1),
  bestLine: Pick,
  bestMove: Pick,
});
export type VerdictDraft = z.infer<typeof VerdictDraft>;

const inRange = (n: number) => Number.isInteger(n) && n >= 1 && n <= 10;
const settle = (n: number) => Math.min(10, Math.max(1, Math.round(n)));

/** 여섯 항목을 LLM 에게 채점하게 하고, 합계와 승자는 코드가 계산한다 */
export class BattleJudge {
  private readonly gateway: ModelGateway;

  constructor(gateway: ModelGateway) {
    this.gateway = gateway;
  }

  async judge(request: BattleRequest, items: Record<Side, Manifestation>, turns: readonly Turn[], signal?: AbortSignal): Promise<{ verdict: Verdict; highlights: Highlight[] }> {
    // 먼저 보여 준 쪽이 점수를 더 받는 경향이 있어서 순서를 섞는다
    const first: Side = hash(`judge:${request.id}`) % 2 ? 'b' : 'a';
    const { mode, topic, a, b } = request;
    const input: JudgeInput = { mode, topic, a, b, items, turns, first };
    const { data, provenance } = await this.gateway.run({
      task: 'battle.judge',
      system: JUDGE_SYSTEM,
      messages: judgeMessages(input),
      schema: VerdictDraft,
      effort: 'medium',
      context: input,
      ...(signal ? { signal } : {}),
      review: (d) => {
        const odd = CRITERION_KEYS.find((k) => !inRange(d.scores[k].first) || !inRange(d.scores[k].second));
        if (odd) return `${CRITERIA[odd]} 점수가 1부터 10까지의 정수가 아니다.`;
        if ([1, 2, 3].some((r) => !d.rounds.some((x) => x.round === r))) return '1, 2, 3라운드를 하나씩 모두 적어라.';
        if (!turns[d.bestLine.line - 1]?.speech || !turns[d.bestMove.line - 1]?.action) return `줄 번호는 1부터 ${turns.length}까지, 말이나 행동이 있는 줄이어야 한다.`;
        const diagnosis = findDiagnosis([d.comment, ...CRITERION_KEYS.map((k) => d.scores[k].reason)].join('\n'));
        return diagnosis ? `‘${diagnosis}’처럼 심리나 병을 진단하는 말은 쓸 수 없다.` : null;
      },
    });

    const side = (order: 'first' | 'second'): Side => (order === 'first' ? first : first === 'a' ? 'b' : 'a');
    const pointOf = (key: Criterion, who: Side) => settle(data.scores[key][who === first ? 'first' : 'second']);
    const totals = { a: 0, b: 0 };
    const scores = {} as Verdict['scores'];
    for (const key of CRITERION_KEYS) {
      scores[key] = { a: pointOf(key, 'a'), b: pointOf(key, 'b'), reason: clip(data.scores[key].reason, 200) };
      totals.a += scores[key].a;
      totals.b += scores[key].b;
    }
    const highlight = (kind: Highlight['kind'], { line, why }: { line: number; why: string }): Highlight[] => {
      const turn = turns[line - 1];
      return turn ? [{ kind, turnId: turn.id, why: clip(why, 120), by: 'judge' }] : [];
    };
    return {
      verdict: {
        scores,
        totals,
        winner: totals.a === totals.b ? 'draw' : totals.a > totals.b ? 'a' : 'b',
        rounds: [1, 2, 3].flatMap((round) => {
          const found = data.rounds.find((r) => r.round === round);
          return found ? [{ round, edge: found.edge === 'even' ? ('even' as const) : side(found.edge), note: clip(found.note, 120) }] : [];
        }),
        comment: clip(data.comment, 300),
        provenance,
      },
      highlights: [...highlight('line', data.bestLine), ...highlight('move', data.bestMove)],
    };
  }
}
