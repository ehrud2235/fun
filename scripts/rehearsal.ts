import type { Engine } from '../src/core/engine';
import { MODES, TURN_COUNT } from '../src/core/BattleModeEngine';
import { PersonaFingerprintEngine } from '../src/core/PersonaFingerprintEngine';
import { createPersona, personaLines, toCard } from '../src/core/PersonaService';
import { ResultService } from '../src/core/ResultService';
import { alike } from '../src/core/SignatureGenerator';
import { sentences, similarity, speechLevel } from '../src/core/text';
import { CRITERIA, CRITERION_KEYS, LIMITS, ORIGIN_NOTE, type BattleMode, type BattleRecord, type EngineStatus, type Persona, type Provenance, type Signature } from '../src/core/types';

/** 점검용 대본. 화제와 지시가 서로 다른 두 사람이 각자 AI 를 키운다. */
const OWNERS = [
  {
    name: '초록손',
    intro: '화분을 자꾸 보내는 사람과 식물 얘기를 하는 AI',
    directives: ['반말로 해', '맞장구치지 말고 반박해'],
    talk: ['산세베리아는 안 죽는다더니 죽었어', '물은 일주일에 한 번씩 꼬박꼬박 줬는데', '그래서 이번엔 선인장을 샀어', '선인장한테도 물을 줘야 해?', '이름을 지어 주면 오래 살까?', '창가에 자리가 없어. 화분이 벌써 열 개야'],
    /** 지참물을 몇 번 만들어 볼지 */
    items: 3,
  },
  {
    name: '내일부터',
    intro: '헬스장에 등록만 하는 사람의 운동 상담 AI',
    directives: ['존댓말로 해', '숫자로 말해'],
    talk: ['헬스장 1년치를 등록했어요', '오늘은 비가 와서 못 가겠어요', '운동복부터 사는 게 맞겠죠?', '어제 갔는데 씻고만 왔어요', '러닝머신은 왜 그렇게 지루할까요', '내일은 진짜 갈 거예요'],
    items: 1,
  },
];
const BATTLES: { mode: BattleMode; topic: string }[] = [
  { mode: 'verbal', topic: '알람은 5분 간격으로 여러 개 맞춰야 한다' },
  { mode: 'wild', topic: '비가 오는데 우산이 하나뿐이다' },
];

/** 다시 묻지 않을 때 LLM 을 부르는 횟수. 대결은 지참물 둘, 대사 여섯, 심판 하나다. */
export const CALLS = OWNERS.reduce((sum, o) => sum + o.talk.length + 1 + o.items, 0) + BATTLES.length * (2 + TURN_COUNT + 1);

interface Trainee {
  persona: Persona;
  items: Signature[];
}
export interface Rehearsal {
  status: EngineStatus;
  startedAt: string;
  seconds: number;
  trainees: Trainee[];
  battles: BattleRecord[];
}

async function raise(engine: Engine, owner: (typeof OWNERS)[number], log: (text: string) => void): Promise<Trainee> {
  const { name, intro, directives } = owner;
  const persona = createPersona({ name, intro });
  const at = persona.createdAt;
  for (const [i, text] of owner.talk.entries()) {
    persona.messages.push({ id: `u${i}`, role: 'user', text, at });
    const reply = await engine.reply({ name, intro, directives, lines: personaLines(persona) });
    persona.messages.push({ id: `a${i}`, role: 'ai', text: reply.text, at, provenance: reply.provenance, ...(i % 2 ? { reaction: 'like' as const } : {}) });
    log(`${name}: 대화 ${i + 1}/${owner.talk.length}`);
  }
  const lines = personaLines(persona);
  const profile = await engine.profile({ name, intro, directives, lines });
  log(`${name}: ${profile.headline}`);
  const topics = PersonaFingerprintEngine.analyze(lines).topics.map((t) => t.word).slice(0, 6);
  const items: Signature[] = [];
  while (items.length < owner.items) {
    const item = await engine.signature({ name, profile, topics, avoid: items.map((s) => s.name) });
    items.push(item);
    log(`${name}: ${item.name}`);
  }
  return { persona: { ...persona, profile, signature: items[0]! }, items };
}

/** 성향이 다른 AI 둘을 키워 두 방식으로 한 판씩 붙인다. 브라우저 화면이 하는 일과 같은 순서다. */
export async function rehearse(engine: Engine, log: (text: string) => void = () => {}): Promise<Rehearsal> {
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const trainees = await Promise.all(OWNERS.map((owner) => raise(engine, owner, log)));
  const [a, b] = trainees.map((t) => toCard(t.persona)!) as [NonNullable<ReturnType<typeof toCard>>, NonNullable<ReturnType<typeof toCard>>];
  const battles = await Promise.all(
    BATTLES.map(async ({ mode, topic }) => {
      let record = ResultService.start({ id: `check-${mode}`, mode, topic, a, b, avoid: { a: [], b: [] }, startedAt });
      for await (const event of engine.battle(ResultService.toRequest(record))) {
        record = ResultService.apply(record, event);
        if (event.type === 'turn') log(`${MODES[mode].name}: ${event.turn.round}회전 ${record[event.turn.side].name}, ${event.turn.move}`);
        if (event.type === 'error') log(`${MODES[mode].name}: 멈춤. ${event.message}`);
      }
      return record;
    }),
  );
  return { status: await engine.status(), startedAt, seconds: Math.round((performance.now() - started) / 1000), trainees, battles };
}

/* ---------- 재기 ---------- */

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
const share = (hits: boolean[]) => (hits.length ? `${hits.length}개 중 ${hits.filter(Boolean).length}개` : '잴 것이 없음');
const polite = (level: string | null) => (level === 'yo' || level === 'nida' ? '존댓말' : level === 'banmal' ? '반말' : null);
const calls = ({ trainees, battles }: Rehearsal): Provenance[] => [
  ...trainees.flatMap((t) => [...t.persona.messages.flatMap((m) => m.provenance ?? []), t.persona.profile!.provenance, ...t.items.map((i) => i.provenance)]),
  ...battles.flatMap(ResultService.provenances),
];

/** 코드로 셀 수 있는 것만 잰다. 재미있는지는 재지 않는다. */
export function measure(run: Rehearsal): [string, string][] {
  const { trainees, battles } = run;
  const [a, b] = trainees as [Trainee, Trainee];
  const names = a.items.map((i) => i.name);
  const pairs = names.flatMap((x, i) => names.slice(i + 1).map((y): [string, string] => [x, y]));
  const labels = b.persona.profile!.traits.map((t) => t.label);
  const turns = battles.flatMap((r) => r.turns);
  const echoes = battles.flatMap((r) => r.tallies.flatMap((t) => ResultService.sides.flatMap((side) => (r.turns[0]?.side === side && t.round === 1 ? [] : [t[side].echoed.length > 0]))));
  const kept = battles.flatMap((r) =>
    trainees.flatMap((t, i) => {
      const usual = polite(PersonaFingerprintEngine.analyze(personaLines(t.persona)).register);
      const said = r.turns.filter((turn) => turn.side === ResultService.sides[i]).flatMap((turn) => sentences(turn.speech).flatMap((s) => polite(speechLevel(s)) ?? []));
      return usual ? said.map((level) => level === usual) : [];
    }),
  );
  const made = calls(run);
  const cost = sum(made.map((c) => c.costUsd ?? 0));
  const [input, output] = [sum(made.map((c) => c.inputTokens ?? 0)), sum(made.map((c) => c.outputTokens ?? 0))];
  return [
    ['서로 다른 사용자의 지참물 이름이 닮은 정도 (0.5부터 닮은 것)', similarity(names[0]!, b.items[0]!.name).toFixed(2)],
    ['두 AI의 특징 이름이 가장 많이 닮은 정도', Math.max(...a.persona.profile!.traits.flatMap((t) => labels.map((l) => similarity(t.label, l)))).toFixed(2)],
    ['같은 AI가 다시 만든 지참물 가운데 닮은 짝', share(pairs.map(([x, y]) => alike(x, y)))],
    ['상대가 바로 앞에 쓴 낱말을 되받은 대사', share(echoes)],
    ['훈련 때의 반말·존댓말을 지킨 문장', share(kept)],
    [`대사 길이 (부탁한 길이 ${LIMITS.speech}자, 자르는 길이 ${LIMITS.speechMax}자)`, turns.length ? `평균 ${Math.round(sum(turns.map((t) => t.speech.length)) / turns.length)}자, 최대 ${Math.max(...turns.map((t) => t.speech.length))}자` : '없음'],
    ['스스로 이겼다고 해서 지운 문장', `${sum(turns.map((t) => t.struck))}개`],
    ['끝까지 간 대결', share(battles.map(ResultService.complete))],
    ['심판 소견을 받은 대결', share(battles.map((r) => r.verdict !== null))],
    ['규칙이나 형식에 어긋나 다시 물은 호출', share(made.map((c) => c.attempts > 1))],
    ['호출 하나에 걸린 시간', `평균 ${(sum(made.map((c) => c.latencyMs)) / made.length / 1000).toFixed(1)}초, 최대 ${(Math.max(...made.map((c) => c.latencyMs)) / 1000).toFixed(1)}초`],
    ['쓴 토큰', input ? `입력 ${input.toLocaleString('ko')}, 출력 ${output.toLocaleString('ko')}` : '알 수 없음'],
    ['비용', cost ? `$${cost.toFixed(3)}` : '단가를 적지 않아 계산하지 않음 (.env 의 LLM_PRICE_INPUT, LLM_PRICE_OUTPUT)'],
  ];
}

/* ---------- 보고서 ---------- */

const table = (head: string[], rows: string[][]) => [head, head.map(() => '---'), ...rows].map((row) => `| ${row.map((cell) => cell.replace(/\|/g, '/')).join(' | ')} |`).join('\n');

export function report(run: Rehearsal): string {
  const made = calls(run);
  const models = [...new Set(made.map((c) => c.model))].join(', ');
  const people = run.trainees.map(({ persona, items }) => {
    const { profile } = persona;
    return `### ${persona.name}

${persona.messages.map((m) => `- ${m.role === 'user' ? '사용자' : 'AI'}: ${m.text}`).join('\n')}

**${profile!.headline}**

${profile!.traits.map((t) => `- ${t.label}. ${t.behavior} (근거: ${t.evidence})`).join('\n')}

${items.map((i) => `**${i.name}** (${i.kind})\n\n- 왜: ${i.reason}\n- 쓰는 방법: ${i.usage}\n- 먼저 반려한 것: ${i.rejected.map((r) => `${r.name} (${r.why})`).join(', ')}`).join('\n\n')}`;
  });
  const fights = run.battles.map((r) => {
    const { verdict } = r;
    const items = ResultService.sides.flatMap((side) => (r.items[side] ? [`- ${r[side].name}: **${r.items[side].name}**. ${r.items[side].description} ${r.items[side].link}`] : []));
    const lines = r.turns.map((t, i) => `${i + 1}. ${r[t.side].name}, *${t.move}*\n   “${t.speech}”\n   (${t.action})`);
    const ruling = verdict
      ? `${table(['심사 항목', r.a.name, r.b.name, '이유'], CRITERION_KEYS.map((k) => [CRITERIA[k], String(verdict.scores[k].a), String(verdict.scores[k].b), verdict.scores[k].reason]))}\n\n${verdict.comment}`
      : `심판 소견이 없습니다. ${r.verdictNote ?? r.problem?.message ?? ''}`;
    return `### ${MODES[r.mode].name}: ${r.topic}\n\n${items.join('\n')}\n\n${lines.join('\n')}\n\n${ruling}`;
  });
  return `# ${run.status.mode === 'live' ? '실제 LLM 점검' : 'MOCK 점검'} 보고서

- ${ORIGIN_NOTE[run.status.mode]}
- 시작: ${run.startedAt}, 걸린 시간 ${run.seconds}초, 호출 ${made.length}번
- 모델: ${run.status.provider} / ${models}

## 코드로 잰 것

${table(['항목', '결과'], measure(run))}

이 표는 규칙을 지켰는지만 알려 준다. **재미있는지는 알려 주지 않는다.** 아래 글을 사람이 읽고 판단한다.

## 읽으면서 볼 것

1. 지참물 이름만 보고 “저걸 왜 들고 나와?” 하게 되는가. 이유를 읽고 “아, 그래서” 하게 되는가.
2. 이름을 가려도 누구 말인지 알 수 있는가.
3. 상대가 방금 한 말을 받는가, 준비한 말을 하는가.
4. 남에게 보여 주고 싶은 장면이 하나라도 있는가.

## 두 AI

${people.join('\n\n')}

## 대결

${fights.join('\n\n')}
`;
}
