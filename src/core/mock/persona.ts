import type { ProfileDraft } from '../PersonaService';
import { PersonaFingerprintEngine } from '../PersonaFingerprintEngine';
import { hash, type Rng } from '../random';
import { josa, keyword, sentences, similarity, toLevel } from '../text';
import type { Fingerprint, ProfileRequest, Register, ReplyRequest, Signal } from '../types';
import { fill, habitFromDirectives, habitFromSignals, HABITS, levelFromDirectives, mainTopic, wantsShort, type Habit } from './habits';

/** 지시 → 사용자의 말버릇 → 이름 순으로 버릇을 정한다. 완전히 무작위로 고르지 않는다. */
function trainingHabit(request: ReplyRequest, fingerprint: Fingerprint): Habit {
  return (
    habitFromDirectives([request.intro, ...request.directives]) ??
    habitFromSignals(fingerprint.userSignals) ??
    HABITS[hash(request.name + request.intro) % HABITS.length]!
  );
}

export function mockReply(request: ReplyRequest, random: Rng): { text: string } {
  const fingerprint = PersonaFingerprintEngine.analyze(request.lines);
  const habit = trainingHabit(request, fingerprint);
  const last = request.lines.findLast((l) => l.role === 'user')?.text ?? '';
  const k = fingerprint.topics.find((t) => last.includes(t.word))?.word ?? keyword(last) ?? mainTopic(fingerprint) ?? '그것';
  const level = levelFromDirectives(request.directives) ?? habit.level;
  const said = request.lines.filter((l) => l.role === 'ai');
  const render = (template: string) => toLevel(fill(template, { k }), level);
  const templates = random.shuffle(habit.replies);
  // 별로라고 한 답과 이미 한 답을 피한다
  const recent = said.slice(-habit.replies.length + 1);
  const fresh = templates.filter((t) => ![...recent, ...said.filter((l) => l.reaction === 'dislike')].some((l) => similarity(l.text, render(t)) > 0.5));
  const text = render((fresh[0] ?? templates[0])!);
  return { text: wantsShort(request.directives) ? sentences(text)[0]! : text };
}

/* ---------- 프로필 ---------- */

const BEHAVIOR: Record<string, string> = {
  number: '무엇을 묻든 숫자와 단위를 붙여 대답한다.',
  list: '대답을 순서대로 나누어 번호를 매긴다.',
  condition: '바로 답하지 않고 경우를 둘 이상으로 나눈다.',
  counter: '맞장구를 치기 전에 일단 반대쪽을 짚는다.',
  evidence: '근거가 있는지 먼저 확인하고 나서 말한다.',
  question: '대답 대신 질문을 하나 돌려준다.',
  paren: '말을 끝내고 나서 괄호를 열어 단서를 붙인다.',
  ellipsis: '말끝을 흐리고 상대가 마저 짐작하게 둔다.',
  exclaim: '별일 아닌 말에도 느낌표를 붙인다.',
  tilde: '말끝을 물결로 늘인다.',
  laugh: '웃음소리를 먼저 적고 본론을 꺼낸다.',
  grand: '사소한 일을 역사와 인류 이야기로 키운다.',
  haggle: '값을 매기고 깎는 말로 대답한다.',
  apology: '사과로 시작해서 할 말을 한다.',
  praise: '칭찬을 먼저 하고 본론으로 들어간다.',
  care: '이야기 중간에 끼니와 잠을 확인한다.',
  hedge: '단정하지 않고 가능성으로 남겨 둔다.',
  certain: '예외 없이 딱 잘라 말한다.',
  metaphor: '설명할 때 다른 물건에 빗댄다.',
  recall: '전에 했던 말을 기억해 두었다가 다시 꺼낸다.',
  short: '한 문장을 짧게 끊는다.',
  long: '한 문장 안에 하고 싶은 말을 다 넣는다.',
};

const LEVEL_GUIDE: Record<Register, string> = {
  banmal: '반말로 말한다.',
  yo: '해요체로 말한다.',
  nida: '‘-습니다’로 끝맺는다.',
  eum: '음슴체로 짧게 끝맺는다.',
  mixed: '반말과 존댓말을 섞어 쓴다.',
};

const evidence = (s: Signal) => (s.id === 'short' || s.id === 'long' ? `한 문장이 평균 ${s.count}자다.` : `AI가 말한 ${s.total}문장 가운데 ${s.count}번 나왔다.`);

export function mockProfile({ request, fingerprint }: { request: ProfileRequest; fingerprint: Fingerprint }): ProfileDraft {
  const cued = habitFromDirectives([request.intro, ...request.directives]);
  const habit = habitFromSignals(fingerprint.signals) ?? cued ?? HABITS[hash(request.name) % HABITS.length]!;
  const k = mainTopic(fingerprint) ?? keyword(request.lines.map((l) => l.text).join('\n')) ?? '이야기';
  const source = fingerprint.signals.find((s) => habit.signals.includes(s.id));
  const register = levelFromDirectives(request.directives) ?? fingerprint.register;

  const traits: ProfileDraft['traits'] = [
    {
      category: habit.category,
      label: habit.label,
      behavior: habit.behavior,
      evidence: source ? evidence(source) : cued ? '사용자가 이렇게 말하라고 시켰다.' : '대화가 아직 적어 어림으로 적었다.',
      signal: source?.id ?? '',
    },
  ];
  for (const s of fingerprint.signals) {
    if (traits.length >= 5) break;
    if (s === source || s.id.startsWith('level:') || habit.signals.includes(s.id)) continue;
    if (s.category === 'phrase' && traits.some((t) => t.category === 'phrase')) continue;
    traits.push({
      category: s.category,
      label: s.label,
      behavior: BEHAVIOR[s.id] ?? (s.id.startsWith('opener:') ? `문장을 시작할 때 ${josa(`‘${s.word}’`, '을/를')} 먼저 꺼낸다.` : `이야기하다가 ${josa(`‘${s.word}’`, '이라는/라는')} 말로 돌아온다.`),
      evidence: evidence(s),
      signal: s.id,
    });
  }
  if (fingerprint.topics[0] && fingerprint.topics[0].count >= 3) {
    traits.push({
      category: 'wording',
      label: `${k} 이야기로 자꾸 돌아온다`,
      behavior: `다른 이야기를 하다가도 ${josa(k, '을/를')} 예로 든다.`,
      evidence: `대화에 ${josa(k, '이/가')} ${fingerprint.topics[0].count}번 나왔다.`,
      signal: '',
    });
  }

  const spoken = fingerprint.signals.filter((s) => s.word).map((s) => s.word!);
  const sayings = habit.catchphrases.map((c) => toLevel(c, register));
  return {
    headline: fill(habit.headline, { k }),
    speechGuide: `${LEVEL_GUIDE[register]} ${habit.guide}`,
    catchphrases: [...new Set([...spoken, ...sayings])].slice(0, 4),
    obsession: fill(habit.obsession, { k }),
    relationship: fingerprint.topics.length > 1 ? `${josa(k, '과/와')} ${fingerprint.topics[1]!.word} 이야기를 자주 꺼내는 사람의 AI` : `${k} 이야기를 자주 꺼내는 사람의 AI`,
    rivalry: habit.rivalry,
    traits,
  };
}
