import { z } from 'zod';
import type { BattleJudge } from './BattleJudge';
import { BattleModeEngine, type Slot } from './BattleModeEngine';
import { ERROR_TEXT, ModelError, type ModelGateway } from './ModelGateway';
import { turnMessages, turnSystem, type TurnInput } from './prompts';
import { ResultService } from './ResultService';
import { screenInput } from './safety';
import type { SignatureGenerator } from './SignatureGenerator';
import type { BattleEvent, BattleRequest, Highlight, Manifestation, Side, Turn, Verdict } from './types';

const TurnDraftSchema = z.object({
  // 받을 낱말을 먼저 고르게 해서, 준비한 말만 늘어놓지 않게 한다
  hook: z.string(),
  move: z.string().min(1),
  speech: z.string().min(1),
  action: z.string(),
});

/**
 * 대결 한 판을 처음부터 끝까지 끌고 간다. 지참물 공개, 여섯 번의 차례, 라운드 집계, 심판 순서다.
 * 한 차례가 끝날 때마다 내보내므로 화면은 기다리지 않고 받아 적는다.
 */
export class BattleOrchestrator {
  private readonly gateway: ModelGateway;
  private readonly signatures: SignatureGenerator;
  private readonly judge: BattleJudge;

  constructor(gateway: ModelGateway, signatures: SignatureGenerator, judge: BattleJudge) {
    this.gateway = gateway;
    this.signatures = signatures;
    this.judge = judge;
  }

  async *run(request: BattleRequest, signal?: AbortSignal): AsyncGenerator<BattleEvent> {
    try {
      yield* this.play(request, signal);
    } catch (error) {
      if (!(error instanceof ModelError)) throw error;
      yield { type: 'error', code: error.code, message: error.message };
    }
  }

  private async *play(request: BattleRequest, signal?: AbortSignal): AsyncGenerator<BattleEvent> {
    const refused = screenInput(request.topic);
    if (refused) throw new ModelError('rejected', refused);
    const schedule = BattleModeEngine.schedule(request.id);
    const turns = [...(request.resume?.turns ?? [])];
    if (turns.some((t, i) => t.round !== schedule[i]?.round || t.side !== schedule[i]?.side)) throw new ModelError('rejected', '이어서 할 수 없는 기록입니다. 새로 시작해 주세요.');

    let items: Record<Side, Manifestation>;
    if (request.resume) {
      items = { a: request.resume.a, b: request.resume.b };
    } else {
      const { a, b, regenerated } = await this.signatures.pair(request, signal);
      items = { a, b };
      for (const side of ResultService.sides) yield { type: 'manifest', side, item: items[side], regenerated: regenerated === side };
    }

    const context = { topic: request.topic, a: request.a, b: request.b, items };
    for (let round = 1; round <= Math.floor(turns.length / 2); round++) yield { type: 'round', tally: ResultService.tally(round, turns, context) };
    for (const slot of schedule.slice(turns.length)) {
      yield { type: 'pending', side: slot.side, round: slot.round };
      const turn = await this.turn(request, items, turns, slot, signal);
      turns.push(turn);
      yield { type: 'turn', turn };
      if (turns.length % 2 === 0) yield { type: 'round', tally: ResultService.tally(slot.round, turns, context) };
    }

    yield { type: 'judging' };
    let ruling: { verdict: Verdict; highlights: Highlight[] } | null = null;
    try {
      ruling = await this.judge.judge(request, items, turns, signal);
      yield { type: 'verdict', verdict: ruling.verdict };
    } catch (error) {
      if (!(error instanceof ModelError) || error.code === 'cancelled') throw error;
      // 심판이 없어도 대결은 성립한다
      yield { type: 'verdict', verdict: null, reason: error.message };
    }
    const office = ResultService.officeHighlights(turns, context);
    yield { type: 'highlights', highlights: (['line', 'move'] as const).flatMap((kind) => [...(ruling?.highlights ?? []), ...office].find((h) => h.kind === kind) ?? []) };
    yield { type: 'done' };
  }

  private async turn(request: BattleRequest, items: Record<Side, Manifestation>, turns: readonly Turn[], slot: Slot, signal?: AbortSignal): Promise<Turn> {
    const { mode, topic, a, b } = request;
    const input: TurnInput = { mode, topic, side: slot.side, slot, a, b, items, turns: [...turns] };
    const own = turns.filter((t) => t.side === slot.side);
    const { data, provenance } = await this.gateway.run({
      task: 'battle.turn',
      system: turnSystem(input),
      messages: turnMessages(input),
      schema: TurnDraftSchema,
      effort: 'medium',
      context: input,
      ...(signal ? { signal } : {}),
      review: (draft) => BattleModeEngine.review(draft, own),
    });
    const settled = BattleModeEngine.settle(data);
    if (!settled.speech && !settled.action) throw new ModelError('invalid_output', ERROR_TEXT.invalid_output);
    return { id: `${request.id}-${turns.length + 1}`, round: slot.round, side: slot.side, ...settled, provenance };
  }
}
