import { useSyncExternalStore } from 'react';
import type { Engine } from '../core/engine';
import { ModelError } from '../core/ModelGateway';
import { MODES } from '../core/BattleModeEngine';
import { exhibitionById } from '../core/exhibition';
import { PersonaFingerprintEngine } from '../core/PersonaFingerprintEngine';
import { createPersona, fromCard, personaLines, signatureFits, toCard } from '../core/PersonaService';
import { newId } from '../core/random';
import { ResultService } from '../core/ResultService';
import { SAMPLES } from '../core/samples';
import { josa } from '../core/text';
import type { Answer, BattleEvent, BattleMode, BattleRecord, ChatLine, ChatMessage, EngineStatus, ErrorCode, FighterCard, Persona, Reaction, Side, SurveyId } from '../core/types';
import { forgetDrafts } from './draft';
import type { SaveService } from './SaveService';

/** 화면을 옮겨 다녀도 이어지는 작업 */
export interface Job {
  running: boolean;
  /** 지금 하고 있는 일 */
  step: string;
  /** 그 일을 시작한 때 */
  since?: number;
  problem?: { code: ErrorCode | 'unknown'; message: string };
  stop?: () => void;
}

export interface State {
  ready: boolean;
  persistent: boolean;
  /** null 이면 아직 확인 중 */
  status: EngineStatus | null;
  statusProblem: string | null;
  personas: Persona[];
  battles: BattleRecord[];
  jobs: Record<string, Job>;
}

const now = () => new Date().toISOString();

const SAMPLE_PERSONAS = SAMPLES.map((card) => fromCard(card, 'sample'));

export interface Fighter {
  card: FighterCard;
  origin: Persona['origin'];
}

/** 대결에 나갈 수 있는 AI. 내 AI, 공유받은 AI, 예시 순서다. */
export const fightersOf = (personas: readonly Persona[]): Fighter[] =>
  [...personas.filter((p) => p.origin === 'mine'), ...personas.filter((p) => p.origin !== 'mine'), ...SAMPLE_PERSONAS].flatMap((p) => {
    const card = toCard(p);
    return card ? [{ card, origin: p.origin }] : [];
  });

/** 기다리는 동안 보여 줄 말 */
function stepOf(event: BattleEvent, record: BattleRecord): string | null {
  if (event.type === 'pending') return `${josa(record[event.side].name, '이/가')} 다음 ${MODES[record.mode].unit}을 고르는 중`;
  return event.type === 'judging' ? '심판이 속기록을 읽는 중' : null;
}

/** 화면 상태와 사용자가 하는 일. LLM 호출은 engine 에, 저장은 save 에 맡긴다. */
export class AppStore {
  private state: State = { ready: false, persistent: true, status: null, statusProblem: null, personas: [], battles: [], jobs: {} };
  private readonly listeners = new Set<() => void>();
  private engine!: Engine;
  private save!: SaveService;

  async start(engine: Engine, save: SaveService) {
    this.engine = engine;
    this.save = save;
    const [personas, battles] = await Promise.all([save.all('personas'), save.all('battles')]);
    this.set({
      ready: true,
      persistent: save.persistent,
      personas: personas.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      // 창이 닫혀 끊긴 대결은 멈춘 것으로 본다
      battles: battles.map((b) => (b.status === 'running' ? { ...b, status: 'stopped' as const } : b)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    });
    await this.checkStatus();
  }

  async checkStatus() {
    try {
      this.set({ status: await this.engine.status(), statusProblem: null });
    } catch (error) {
      this.set({ status: null, statusProblem: error instanceof Error ? error.message : String(error) });
    }
  }

  readonly get = () => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  /** 저장이 도중에 막히면(용량 초과 등) 창을 닫기 전에 알린다 */
  private persist(saving: Promise<void>) {
    saving.catch(() => this.set({ persistent: false }));
  }
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  /* ---------- 작업 ---------- */

  private job(key: string, patch: Partial<Job> | null) {
    const { [key]: current = { running: false, step: '' }, ...rest } = this.state.jobs;
    this.set({ jobs: patch ? { ...rest, [key]: { ...current, ...patch } } : rest });
  }

  /** 같은 열쇠의 작업은 한 번에 하나만 돈다. 실패하면 이유를 남긴다. */
  private async work(key: string, step: string, run: (signal: AbortSignal, report: (step: string) => void) => Promise<void>) {
    if (this.state.jobs[key]?.running) return;
    const controller = new AbortController();
    this.job(key, null);
    this.job(key, { running: true, step, since: Date.now(), stop: () => controller.abort() });
    try {
      await run(controller.signal, (next) => this.job(key, { step: next, since: Date.now() }));
      this.job(key, null);
    } catch (error) {
      if (error instanceof ModelError && error.code === 'cancelled') return this.job(key, null);
      const problem = error instanceof ModelError ? { code: error.code, message: error.message } : { code: 'unknown' as const, message: '예상하지 못한 문제가 생겼습니다. 다시 시도해 주세요.' };
      if (problem.code === 'unknown') console.error(error);
      this.job(key, { running: false, problem });
    }
  }

  dismiss(key: string) {
    this.job(key, null);
  }

  /* ---------- AI ---------- */

  persona(id: string): Persona | undefined {
    return this.state.personas.find((p) => p.id === id) ?? SAMPLE_PERSONAS.find((p) => p.id === id);
  }

  create(input: { name: string; intro: string }): Persona {
    const persona = createPersona(input);
    this.keep(persona);
    return persona;
  }

  private keep(persona: Persona) {
    const personas = [persona, ...this.state.personas.filter((p) => p.id !== persona.id)];
    this.set({ personas });
    this.persist(this.save.put('personas', persona));
  }

  /** 받은 카드를 상대 명단에 올린다. 같은 선수의 카드를 다시 받으면 새것으로 바꾼다. 내 AI 나 예시를 덮어쓰지는 않는다. */
  enlist(card: FighterCard) {
    if ((this.persona(card.id)?.origin ?? 'guest') === 'guest') this.keep(fromCard(card, 'guest'));
  }

  update(id: string, change: (persona: Persona) => Partial<Persona>) {
    const persona = this.persona(id);
    if (!persona || persona.origin === 'sample') return;
    this.keep({ ...persona, ...change(persona), updatedAt: now() });
  }

  removePersona(id: string) {
    for (const job of ['train', 'build', 'item']) this.state.jobs[`${job}:${id}`]?.stop?.();
    this.set({ personas: this.state.personas.filter((p) => p.id !== id) });
    forgetDrafts(id);
    this.persist(this.save.remove('personas', id));
  }

  /* ---------- 훈련 ---------- */

  async send(id: string, text: string) {
    const clean = text.trim();
    if (!clean || this.state.jobs[`train:${id}`]?.running) return;
    this.update(id, (p) => ({ messages: [...p.messages, { id: newId('m'), role: 'user', text: clean, at: now() }] }));
    await this.answer(id);
  }

  /** 마지막 말에 대한 답을 받는다. 실패한 뒤 다시 시도할 때도 쓴다. */
  answer(id: string) {
    return this.work(`train:${id}`, '대답을 쓰는 중', async (signal) => {
      const persona = this.persona(id);
      if (!persona || persona.messages.at(-1)?.role !== 'user') return;
      const reply = await this.engine.reply(
        {
          name: persona.name,
          intro: persona.intro,
          lines: personaLines(persona).slice(-200),
          directives: persona.directives.map((d) => d.text),
          ...(persona.profile ? { profile: persona.profile } : {}),
        },
        signal,
      );
      const message: ChatMessage = { id: newId('m'), role: 'ai', text: reply.text, at: now(), provenance: reply.provenance };
      this.update(id, (p) => ({ messages: [...p.messages, message] }));
    });
  }

  react(id: string, messageId: string, reaction: 'like' | 'dislike') {
    this.update(id, (p) => ({
      messages: p.messages.map((m) => {
        if (m.id !== messageId) return m;
        const { reaction: before, ...rest } = m;
        return before === reaction ? rest : { ...rest, reaction };
      }),
    }));
  }

  direct(id: string, text: string) {
    const clean = text.trim().slice(0, 120);
    if (clean) this.update(id, (p) => ({ directives: [...p.directives.filter((d) => d.text !== clean), { id: newId('d'), text: clean, at: now() }].slice(-30) }));
  }

  undirect(id: string, directiveId: string) {
    this.update(id, (p) => ({ directives: p.directives.filter((d) => d.id !== directiveId) }));
  }

  addMaterial(id: string, title: string, lines: ChatLine[]) {
    this.update(id, (p) => ({ materials: [...p.materials, { id: newId('x'), title, lines, approvedAt: now() }] }));
  }

  removeMaterial(id: string, materialId: string) {
    this.update(id, (p) => ({ materials: p.materials.filter((m) => m.id !== materialId) }));
  }

  /** 대화에서 프로필을 새로 뽑는다. 지참물이 없거나 뿌리가 된 버릇이 사라졌으면 지참물도 만든다. */
  build(id: string) {
    return this.work(`build:${id}`, '대화를 읽고 버릇을 정리하는 중', async (signal, report) => {
      const persona = this.persona(id);
      if (!persona) return;
      const profile = await this.engine.profile(
        {
          name: persona.name,
          intro: persona.intro,
          lines: personaLines(persona).slice(-1000),
          directives: persona.directives.map((d) => d.text),
          ...(persona.profile ? { previous: persona.profile } : {}),
        },
        signal,
      );
      this.update(id, () => ({ profile }));
      const next = this.persona(id);
      if (next && !signatureFits(next)) {
        report('버릇에서 지참물을 고르는 중');
        await this.issue(id, signal);
      }
    });
  }

  /** 프로필은 그대로 두고 지참물만 다시 만든다 */
  remake(id: string) {
    return this.work(`item:${id}`, '흔한 것부터 반려하는 중', (signal) => this.issue(id, signal));
  }

  private async issue(id: string, signal: AbortSignal) {
    const persona = this.persona(id);
    if (!persona?.profile) return;
    const avoid = [...persona.pastSignatures, ...(persona.signature ? [persona.signature.name] : [])];
    const topics = PersonaFingerprintEngine.analyze(personaLines(persona)).topics.map((t) => t.word);
    const signature = await this.engine.signature({ name: persona.name, profile: persona.profile, topics: topics.slice(0, 6), avoid: avoid.slice(-20) }, signal);
    this.update(id, () => ({ signature, pastSignatures: avoid.slice(-30) }));
  }

  /* ---------- 대결 ---------- */

  battle(id: string): BattleRecord | undefined {
    return this.state.battles.find((b) => b.id === id) ?? exhibitionById(id);
  }

  private record(battle: BattleRecord) {
    const kept = this.state.battles.some((b) => b.id === battle.id);
    this.set({ battles: kept ? this.state.battles.map((b) => (b.id === battle.id ? battle : b)) : [battle, ...this.state.battles] });
    this.persist(this.save.put('battles', battle));
  }

  updateBattle(id: string, change: (battle: BattleRecord) => BattleRecord) {
    const battle = this.battle(id);
    if (!battle) return;
    // 예시 경기는 반응을 남길 때 비로소 내 기록이 된다
    this.record(change(this.state.battles.includes(battle) ? battle : { ...battle, startedAt: now() }));
  }

  /** 새 대결을 접수하고 바로 시작한다. 돌려주는 것은 대결 번호다. */
  startBattle(input: { mode: BattleMode; topic: string; a: FighterCard; b: FighterCard }): string {
    const { battles } = this.state;
    const avoid = { a: ResultService.recentItems(battles, input.a.id), b: ResultService.recentItems(battles, input.b.id) };
    const record = ResultService.start({ ...input, id: newId('b'), avoid, startedAt: now() });
    this.record(record);
    void this.runBattle(record.id);
    return record.id;
  }

  /** 대결을 돌린다. 끝난 부분이 있으면 그다음부터 이어 간다. 벌어진 일은 그때그때 저장한다. */
  runBattle(id: string) {
    return this.work(`battle:${id}`, '심사대에서 지참물을 살피는 중', async (signal, report) => {
      const battle = this.battle(id);
      if (!battle) return;
      this.updateBattle(id, ({ problem: _, ...rest }) => ({ ...rest, status: 'running' }));
      try {
        for await (const event of this.engine.battle(ResultService.toRequest(battle), signal)) {
          this.updateBattle(id, (b) => ResultService.apply(b, event));
          const step = stepOf(event, battle);
          if (step) report(step);
        }
      } catch (error) {
        const known = error instanceof ModelError && error.code !== 'cancelled' ? { problem: { code: error.code, message: error.message } } : {};
        this.updateBattle(id, (b) => ({ ...b, ...known, status: 'stopped' }));
        if (!(error instanceof ModelError)) throw error;
      }
    });
  }

  stamp(id: string, key: string, reaction: Reaction) {
    this.updateBattle(id, (b) => ResultService.react(b, key, reaction));
  }

  vote(id: string, side: Side) {
    this.updateBattle(id, (b) => ResultService.vote(b, side));
  }

  survey(id: string, question: SurveyId, answer: Answer) {
    this.updateBattle(id, (b) => ResultService.answer(b, question, answer));
  }

  stopBattle(id: string) {
    this.state.jobs[`battle:${id}`]?.stop?.();
  }

  removeBattle(id: string) {
    this.stopBattle(id);
    this.set({ battles: this.state.battles.filter((b) => b.id !== id) });
    this.persist(this.save.remove('battles', id));
  }
}

export const store = new AppStore();
export const useStore = (): State => useSyncExternalStore(store.subscribe, store.get);
export const useJob = (key: string): Job | undefined => useStore().jobs[key];
