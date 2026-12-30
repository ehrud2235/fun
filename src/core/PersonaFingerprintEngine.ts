import { josa, sentences, speechLevel, topicWords, words, type SpeechLevel } from './text';
import type { ChatLine, Fingerprint, Register, Signal, TraitCategory } from './types';

interface Detector {
  id: string;
  category: TraitCategory;
  label: string;
  /** 문장 하나에서 몇 번 나타나는지 */
  count: (sentence: string) => number;
  /**
   * 문장당 이 정도면 평범하다고 보는 횟수.
   * 말뭉치에서 잰 값이 아니라 개발자가 정한 어림값이다.
   */
  usual: number;
}

const hits = (pattern: RegExp) => (s: string) => s.match(pattern)?.length ?? 0;

const DETECTORS: Detector[] = [
  { id: 'number', category: 'solving', label: '숫자와 단위를 붙여 말한다', usual: 0.12, count: hits(/\d+(?:[.,]\d+)?\s?(?:%|퍼센트|도|분|초|시간|g|kg|ml|l|원|만원|번|회|개|cm|mm|km|m|배|칸|층|명|점|단계)/gi) },
  { id: 'list', category: 'solving', label: '무엇이든 순서를 매겨 나눈다', usual: 0.05, count: hits(/첫째|둘째|셋째|(?:^|\s)\d+[.)]\s|첫 번째|두 번째|세 번째|단계/g) },
  { id: 'condition', category: 'solving', label: '경우의 수를 먼저 나눈다', usual: 0.08, count: hits(/만약|경우에|이라면\s|다면\s|으면\s/g) },
  { id: 'counter', category: 'argument', label: '일단 받아치고 본다', usual: 0.1, count: hits(/아니 |아닌데|근데|그런데|하지만|반대로|오히려|그건 아니/g) },
  { id: 'evidence', category: 'argument', label: '근거와 출처를 따진다', usual: 0.03, count: hits(/근거|출처|통계|연구|데이터|논문|팩트|증거/g) },
  { id: 'question', category: 'argument', label: '대답 대신 되묻는다', usual: 0.22, count: (s) => (/\?/.test(s) ? 1 : 0) },
  { id: 'paren', category: 'sentence', label: '괄호를 열어 덧붙인다', usual: 0.04, count: hits(/\([^)]{1,}\)|\*[^*]+\*/g) },
  { id: 'ellipsis', category: 'tone', label: '말끝을 흐린다', usual: 0.06, count: hits(/…|\.{2,}/g) },
  { id: 'exclaim', category: 'tone', label: '느낌표로 끝낸다', usual: 0.15, count: (s) => (/!/.test(s) ? 1 : 0) },
  { id: 'tilde', category: 'tone', label: '말끝에 물결을 붙인다', usual: 0.05, count: hits(/~/g) },
  { id: 'laugh', category: 'humor', label: '웃으면서 말한다', usual: 0.1, count: hits(/[ㅋㅎ]{2,}/g) },
  { id: 'grand', category: 'humor', label: '작은 일을 크게 부풀린다', usual: 0.03, count: hits(/인류|역사|우주|문명|전설|운명|세기의|국가|세계|목숨|인생|역대급|시대/g) },
  { id: 'haggle', category: 'argument', label: '값을 매기고 깎는다', usual: 0.02, count: hits(/깎|할인|흥정|네고|반값|정가|직거래|쿨거래|비싸|얼마/g) },
  { id: 'apology', category: 'attitude', label: '사과부터 한다', usual: 0.03, count: hits(/죄송|미안|송구|양해|실례/g) },
  { id: 'praise', category: 'attitude', label: '칭찬으로 시작한다', usual: 0.05, count: hits(/좋은 질문|훌륭|대단|멋지|멋진|최고/g) },
  { id: 'care', category: 'attitude', label: '밥과 잠부터 챙긴다', usual: 0.04, count: hits(/밥|끼니|챙겨|따뜻|감기|든든|한 숟갈|반찬|잠은/g) },
  { id: 'hedge', category: 'tone', label: '단정하지 않는다', usual: 0.1, count: hits(/아마|것 같|수도 있|일지도|글쎄/g) },
  { id: 'certain', category: 'tone', label: '딱 잘라 말한다', usual: 0.04, count: hits(/무조건|절대|반드시|당연|확실/g) },
  { id: 'metaphor', category: 'metaphor', label: '다른 것에 빗대어 말한다', usual: 0.05, count: hits(/마치|처럼|같은 거|비유하|듯이/g) },
  { id: 'recall', category: 'quirk', label: '지난 일을 다시 꺼낸다', usual: 0.03, count: hits(/그때|아까|지난번|저번|예전|옛날|기억/g) },
];

const LEVEL_LABEL: Record<SpeechLevel, string> = {
  banmal: '반말로 말한다',
  yo: '해요체로 말한다',
  nida: '합쇼체로 말한다',
  eum: '음슴체로 말한다',
};

/** 평소보다 얼마나 두드러지는지 0~1. 한두 번 나온 것은 낮게 본다. */
function strength(count: number, total: number, usual: number): number {
  if (count < 2 || !total) return 0;
  const lift = count / total / usual;
  if (lift <= 1) return 0;
  return Math.round(((lift - 1) / (lift + 3)) * Math.min(1, count / 4) * 100) / 100;
}

function dominantLevel(list: readonly string[]): { register: Register; count: number; total: number } {
  const counts: Record<SpeechLevel, number> = { banmal: 0, yo: 0, nida: 0, eum: 0 };
  let total = 0;
  for (const s of list) {
    const level = speechLevel(s);
    if (!level) continue;
    counts[level]++;
    total++;
  }
  const [level, count] = (Object.entries(counts) as [SpeechLevel, number][]).sort((a, b) => b[1] - a[1])[0]!;
  return { register: total && count / total >= 0.6 ? level : 'mixed', count, total };
}

/** 문장 첫머리에 되풀이되는 말. 낱말 목록을 정해 두지 않고 실제로 나온 것을 센다. */
function openers(list: readonly string[]): Signal[] {
  const counts = new Map<string, number>();
  for (const s of list) {
    const first = words(s)[0];
    if (first && first.length <= 6 && !/^\p{N}/u.test(first)) counts.set(first, (counts.get(first) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, n]) => n >= 2 && n / list.length >= 0.12)
    .map(([word, count]) => ({
      id: `opener:${word}`,
      category: 'phrase' as const,
      label: `말문을 ${josa(`‘${word}’`, '으로/로')} 연다`,
      count,
      total: list.length,
      strength: Math.min(1, Math.round((count / list.length) * 1.6 * Math.min(1, count / 3) * 100) / 100),
      word,
    }));
}

/** 두세 낱말짜리 말버릇 */
function phrases(list: readonly string[]): Signal[] {
  const counts = new Map<string, number>();
  for (const s of list) {
    const w = words(s);
    const seen = new Set<string>();
    for (const size of [3, 2]) {
      for (let i = 0; i + size <= w.length; i++) seen.add(w.slice(i, i + size).join(' '));
    }
    for (const p of seen) counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  const found = [...counts].filter(([p, n]) => n >= 2 && p.length >= 5).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
  const kept: [string, number][] = [];
  for (const [p, n] of found) if (!kept.some(([k]) => k.includes(p) || p.includes(k))) kept.push([p, n]);
  return kept.slice(0, 3).map(([word, count]) => ({
    id: `phrase:${word}`,
    category: 'phrase',
    label: `${josa(`‘${word}’`, '이라는/라는')} 말을 되풀이한다`,
    count,
    total: list.length,
    strength: Math.min(1, Math.round((count / 6) * 100) / 100),
    word,
  }));
}

function lengthSignal(list: readonly string[]): Signal[] {
  if (list.length < 4) return [];
  const average = list.reduce((sum, s) => sum + s.length, 0) / list.length;
  const base = { category: 'sentence' as const, count: Math.round(average), total: list.length };
  if (average < 13) return [{ ...base, id: 'short', label: '짧게 끊어 말한다', strength: 0.4 }];
  if (average > 48) return [{ ...base, id: 'long', label: '한 문장이 길다', strength: 0.4 }];
  return [];
}

function collect(list: readonly string[]): Signal[] {
  if (!list.length) return [];
  const found: Signal[] = DETECTORS.map((d) => {
    const count = list.reduce((sum, s) => sum + d.count(s), 0);
    return { id: d.id, category: d.category, label: d.label, count, total: list.length, strength: strength(count, list.length, d.usual) };
  });
  const level = dominantLevel(list);
  if (level.register !== 'mixed') {
    found.push({ id: `level:${level.register}`, category: 'tone', label: LEVEL_LABEL[level.register], count: level.count, total: level.total, strength: 0.15 });
  }
  const repeated = phrases(list);
  // ‘결론은 반대’를 되풀이한다면 ‘결론은’으로 시작한다는 말은 덧붙이지 않는다
  const starts = openers(list).filter((o) => !repeated.some((p) => p.word!.startsWith(`${o.word} `) && p.count >= o.count));
  return [...found, ...starts, ...repeated, ...lengthSignal(list)]
    .filter((s) => s.strength > 0)
    .sort((a, b) => b.strength - a.strength || b.count - a.count);
}

/**
 * 대화에서 셀 수 있는 버릇을 센다. LLM 을 부르지 않으므로 훈련실에서 바로 보여 줄 수 있고,
 * 프로필을 만들 때는 LLM 에게 근거로 넘긴다. 사람의 심리를 해석하지 않는다.
 */
export const PersonaFingerprintEngine = {
  analyze(lines: readonly ChatLine[]): Fingerprint {
    const ai = lines.filter((l) => l.role === 'ai');
    const user = lines.filter((l) => l.role === 'user');
    const aiSentences = ai.flatMap((l) => sentences(l.text));
    const userSentences = user.flatMap((l) => sentences(l.text));
    const topics = topicWords([...user.map((l) => l.text), ...ai.map((l) => l.text)]).filter((t) => t.count >= 2);
    // ‘라면은’으로 시작하는 문장이 많은 것은 버릇이 아니라 화제다
    const habits = (list: readonly string[]) => collect(list).filter((s) => !s.id.startsWith('opener:') || !topics.some((t) => s.word!.startsWith(t.word)));
    return {
      aiMessages: ai.length,
      userMessages: user.length,
      aiSentences: aiSentences.length,
      userSentences: userSentences.length,
      register: dominantLevel(aiSentences).register,
      signals: habits(aiSentences).slice(0, 10),
      userSignals: habits(userSentences).slice(0, 6),
      topics,
    };
  },

  /** 프로필을 만들기에 대화가 충분한지 0~1 */
  readiness(lines: readonly ChatLine[]): number {
    const user = lines.filter((l) => l.role === 'user').length;
    const ai = lines.filter((l) => l.role === 'ai').length;
    return Math.min(1, Math.min(user, ai) / 4);
  },
};
