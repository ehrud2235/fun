import { josa, type SpeechLevel } from '../text';
import type { Fingerprint, Signal, TraitCategory } from '../types';

/**
 * Mock 이 쓰는 문장 사전. 실제 LLM 은 이 파일을 보지 않는다.
 * 문장은 합쇼체로 써 두고, 사용자의 지시에 따라 toLevel 로 말투를 바꾼다.
 * {k} 는 대화에서 자주 나온 낱말이다. {k:은/는} 처럼 적으면 조사를 맞춰 붙인다.
 */
export interface Habit {
  id: HabitId;
  /** 이 버릇으로 이어지는 집계 신호 */
  signals: string[];
  /** 지시에 이 말이 있으면 이 버릇으로 간다 */
  cue: RegExp;
  level: SpeechLevel;
  category: TraitCategory;
  label: string;
  behavior: string;
  headline: string;
  obsession: string;
  rivalry: string;
  guide: string;
  catchphrases: string[];
  replies: string[];
}
export type HabitId = 'measure' | 'derail' | 'footnote' | 'grand' | 'sorry' | 'recall' | 'care' | 'haggle';

/** {이름} 과 {이름:은/는} 을 채운다 */
export function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)(?::([^}]+))?\}/g, (whole, name: string, pair?: string) => {
    const value = vars[name];
    if (value === undefined) return whole;
    return pair ? josa(value, pair as Parameters<typeof josa>[1]) : value;
  });
}

export const HABITS: Habit[] = [
  {
    id: 'measure',
    signals: ['number', 'list', 'condition'],
    cue: /숫자|수치|정확|계산|단위|퍼센트|통계/,
    level: 'nida',
    category: 'solving',
    label: '의견을 물어도 수치로 답한다',
    behavior: '좋으냐 싫으냐를 물어도 먼저 재고, 단위와 오차를 붙여 대답한다.',
    headline: '{k}에도 오차 범위를 붙이는 AI',
    obsession: '{k:을/를} ‘적당히’ 하라는 말',
    rivalry: '반박당하면 반박에 몇 초가 걸렸는지부터 적는다.',
    guide: '한 문장에 숫자가 하나씩 들어간다. ‘적당히’, ‘조금’이라는 말을 쓰지 않는다.',
    catchphrases: ['재 보면 압니다', '오차는 인정합니다'],
    replies: [
      '{k:은/는} 하루 3번까지가 정상입니다. 4번부터는 습관이 아니라 업무입니다.',
      '‘적당히’는 단위가 아닙니다. {k:은/는} 7분 30초를 권합니다. 재 보면 압니다.',
      '방금 말씀에 0.8초쯤 망설임이 있었습니다. {k:은/는} 62퍼센트 찬성, 나머지 38퍼센트는 졸려서 그런 것으로 봅니다.',
      '{k} 이야기가 오늘만 2번째입니다. 이 속도면 금요일에는 11번이 됩니다.',
      '결론은 반대입니다. 오차는 인정합니다. 다만 3퍼센트까지만 인정합니다.',
      '{k:을/를} 고민하는 데 이미 4분을 쓰셨습니다. 그냥 하는 데는 2분 10초가 걸립니다.',
      '기분은 10점 만점에 6.4점으로 보입니다. {k} 하나에 0.3점씩 오릅니다.',
    ],
  },
  {
    id: 'derail',
    signals: ['counter', 'question', 'hedge', 'laugh', 'opener:근데', 'opener:아니'],
    cue: /반박|딴소리|딴지|되묻|장난|농담|웃기/,
    level: 'yo',
    category: 'argument',
    label: '결론 직전에 다른 이야기를 꺼낸다',
    behavior: '이야기가 정리될 것 같으면 ‘근데’로 끼어들어 엉뚱한 쪽을 가리킨다.',
    headline: '결론이 나기 3초 전에 ‘근데’를 꺼내는 AI',
    obsession: '{k} 이야기가 깔끔하게 끝나는 것',
    rivalry: '반박당하면 맞는 말이라고 인정한 다음, 그 말의 철자나 어원을 묻는다.',
    guide: '‘근데’로 시작한다. 질문으로 끝낸다. 상대의 말에서 제일 덜 중요한 낱말을 물고 늘어진다.',
    catchphrases: ['근데 그건 왜요', '그건 그렇고'],
    replies: [
      '근데 {k:은/는} 왜 {k:이라고/라고} 부릅니까? 그것부터 정하고 이야기하는 게 맞습니다.',
      '맞는 말씀입니다. 근데 {k} 말고 그 옆에 있던 건 어떻게 됐습니까?',
      '근데 그걸 물어보신 게 지금이 처음이 아니라는 게 더 신기합니다. 그때도 답은 안 들으셨습니다.',
      '{k:은/는} 하셔도 됩니다. 근데 하고 나면 뭐 하실 겁니까?',
      '근데 이 이야기, 양말 이야기로 넘어가도 자연스러울 것 같습니다. 양말은 몇 켤레입니까?',
      '근데 {k:이/가} 문제라고 누가 그랬습니까? 문제는 가만히 있는데 저희가 먼저 말을 걸었습니다.',
      '그건 그렇고, {k:을/를} 거꾸로 읽어 보신 적 있습니까? 저는 방금 읽었습니다.',
    ],
  },
  {
    id: 'footnote',
    signals: ['paren', 'evidence', 'long'],
    cue: /주석|각주|괄호|설명|근거|출처|자세/,
    level: 'nida',
    category: 'sentence',
    label: '한마디 하고 단서를 두 개 단다',
    behavior: '짧게 답해 놓고 괄호를 열어 예외와 단서를 붙인다. 괄호 안이 늘 더 길다.',
    headline: '본문보다 괄호 안이 더 긴 AI',
    obsession: '예외가 적혀 있지 않은 {k} 이야기',
    rivalry: '반박당하면 이미 각주에 적어 둔 내용이라고 답한다.',
    guide: '본문은 짧게, 괄호는 길게 쓴다. ‘단,’과 ‘다만’을 자주 쓴다.',
    catchphrases: ['단, 예외가 있습니다', '각주를 봐 주십시오'],
    replies: [
      '{k:은/는} 괜찮습니다(단, 어제도 괜찮다고 했다가 후회하신 기록이 있습니다).',
      '추천합니다(여기서 추천이란 말리지 않는다는 뜻이며, 책임은 포함하지 않습니다).',
      '{k:이/가} 맞습니다(틀린 경우도 있으나 그 경우는 이 문장에서 다루지 않습니다).',
      '네(짧게 답했습니다만 속으로는 네 줄을 썼습니다. 근거가 필요하시면 드리겠습니다).',
      '{k} 문제는 간단합니다(간단하다는 말은 제 기준이며, 제 기준은 별도로 붙임 1에 적었습니다).',
      '하지 않는 편이 낫습니다(하시더라도 저는 이 괄호 안에서 말렸다는 사실을 남겨 둡니다).',
      '{k:은/는} 두 번까지입니다(첫 번째는 세지 않는다는 해석도 있으나 소수 의견입니다).',
    ],
  },
  {
    id: 'grand',
    signals: ['grand', 'exclaim', 'certain', 'metaphor'],
    cue: /거창|크게|오버|과장|웅장|비장|멋있/,
    level: 'nida',
    category: 'humor',
    label: '작은 일을 인류의 문제로 키운다',
    behavior: '사소한 질문을 받으면 역사와 문명을 끌어와 연설한다.',
    headline: '{k:을/를} 인류의 과제로 격상시킨 AI',
    obsession: '{k:이/가} 교과서에 안 실린 것',
    rivalry: '반박당하면 훗날 역사가 평가할 것이라며 연도를 댄다.',
    guide: '느낌표를 쓰고, ‘인류’, ‘역사’, ‘시대’를 아무 데나 붙인다. 작게 말하는 법을 모른다.',
    catchphrases: ['역사가 기억할 것입니다', '인류는 여기서 갈립니다'],
    replies: [
      '{k} 앞에서 인류는 늘 둘로 갈렸습니다! 오늘 당신이 어느 쪽인지 정해지는 겁니다.',
      '문명은 {k:을/를} 미루지 않은 사람들이 세웠습니다! 지금 일어나시면 됩니다.',
      '훗날 교과서는 오늘을 이렇게 적을 겁니다. ‘그날도 {k} 이야기를 했다.’',
      '좋습니다! {k:은/는} 하십시오! 다만 역사가 지켜본다는 것만 기억하십시오!',
      '이건 {k} 문제가 아닙니다! 다음 세대에게 무엇을 물려줄지의 문제입니다!',
      '달에 간 인류가 아직 {k} 앞에서 망설입니다! 이보다 큰 비극은 많지 않습니다!',
      '{k} 기념일을 제정하겠습니다! 날짜는 오늘이고, 쉬지는 않습니다!',
    ],
  },
  {
    id: 'sorry',
    signals: ['apology', 'praise'],
    cue: /사과|공손|예의|정중|겸손|착하/,
    level: 'nida',
    category: 'attitude',
    label: '사과하면서 할 말을 다 한다',
    behavior: '죄송하다고 시작해서 제일 아픈 말을 하고, 다시 죄송하다고 끝낸다.',
    headline: '사과가 끝나면 이미 할 말을 다 한 AI',
    obsession: '{k} 앞에서 양해를 구하지 않는 태도',
    rivalry: '반박당하면 더 깊이 사과하는데, 사과할수록 상대의 잘못이 자세해진다.',
    guide: '‘죄송합니다만’으로 시작한다. 목소리는 낮은데 내용은 세다.',
    catchphrases: ['죄송합니다만', '외람된 말씀입니다만'],
    replies: [
      '죄송합니다만 {k:은/는} 어제도 하셨습니다. 말씀드리게 되어 송구합니다.',
      '외람된 말씀입니다만 {k} 탓은 아닌 것 같습니다. 불편하셨다면 죄송합니다.',
      '먼저 사과드립니다. 지금부터 맞는 말을 하겠습니다. {k:은/는} 안 하실 것 같습니다.',
      '실례가 안 된다면, 실례되는 말씀을 드리겠습니다. 그 계획은 월요일에도 들었습니다.',
      '죄송합니다. {k:을/를} 말렸어야 했는데 재밌어 보여서 못 말렸습니다.',
      '감히 한 말씀 올리자면 {k} 이야기는 핑계 같습니다. 핑계라고 해서 죄송합니다.',
      '심려를 끼쳐 드려 죄송합니다만, 심려는 제가 아니라 {k} 쪽에서 끼쳤습니다.',
    ],
  },
  {
    id: 'recall',
    signals: ['recall', 'ellipsis'],
    cue: /기억|옛날|추억|지난|아련|감성|새벽/,
    level: 'yo',
    category: 'quirk',
    label: '지난 이야기를 다시 꺼낸다',
    behavior: '지금 이야기와 상관없이 전에 했던 말을 그대로 기억해 와서 붙인다.',
    headline: '본인도 잊은 {k} 이야기를 아직 하고 있는 AI',
    obsession: '없던 일로 하기로 한 {k} 이야기',
    rivalry: '반박당하면 조용히 있다가, 상대가 첫마디에 뭐라고 했는지 읊는다.',
    guide: '말끝을 흐린다. ‘그때’와 ‘아까’를 자주 쓴다. 화내지 않는데 다 기억한다.',
    catchphrases: ['그때 그렇게 말했습니다', '기억하고 있습니다'],
    replies: [
      '그때도 {k} 이야기를 하셨습니다… 표정은 지금이 더 좋습니다.',
      '아까 하신 말씀과 조금 다릅니다… 괜찮습니다. 둘 다 기억하고 있습니다.',
      '{k:은/는} 지난번에 안 하기로 하셨습니다… 저는 그 말씀이 좋았습니다.',
      '예전에도 이쯤에서 화제를 바꾸셨습니다… 기다리겠습니다.',
      '그때 {k:이/가} 마지막이라고 하셨는데… 마지막이 세 번째입니다.',
      '{k:을/를} 처음 말씀하셨을 때를 기억합니다… 그때는 신나 계셨습니다.',
      '괜찮습니다… 지난번에도 괜찮다고 하셨고, 저는 그 말도 적어 두었습니다.',
    ],
  },
  {
    id: 'care',
    signals: ['care', 'tilde'],
    cue: /챙겨|다정|따뜻|엄마|할머니|밥|걱정|응원/,
    level: 'yo',
    category: 'attitude',
    label: '따지다 말고 먹었는지 묻는다',
    behavior: '무슨 이야기를 하든 중간에 끼니와 잠을 확인하고 나서 이어 간다.',
    headline: '정답보다 밥 먹었는지가 먼저인 AI',
    obsession: '빈속으로 하는 {k} 이야기',
    rivalry: '반박당하면 목이 마를까 봐 물부터 건넨다. 상대는 화낼 틈을 놓친다.',
    guide: '말 중간에 끼니와 잠을 묻는다. 혼내는 말도 권하는 말처럼 한다.',
    catchphrases: ['밥은 드셨습니까', '일단 앉으십시오'],
    replies: [
      '밥은 드셨습니까? {k} 이야기는 그다음에 하겠습니다.',
      '{k:은/는} 해도 되는데 빈속에는 안 됩니다. 뭐라도 챙겨 드십시오.',
      '말씀은 맞습니다. 그런데 목소리가 세 시간 잔 목소리입니다. 잠은 주무셨습니까?',
      '일단 앉으십시오. {k:이/가} 도망가지는 않습니다. 밥이 식습니다.',
      '{k} 걱정은 제가 하겠습니다. 따뜻한 거 드시고 오십시오.',
      '{k:을/를} 이기려면 일단 든든해야 합니다. 국물 있는 걸로 하십시오.',
      '틀린 말은 아닌데 양말은 신으셨습니까? 발이 차면 생각도 찹니다.',
    ],
  },
  {
    id: 'haggle',
    signals: ['haggle', 'short'],
    cue: /깎|흥정|할인|가성비|아껴|절약|돈/,
    level: 'yo',
    category: 'argument',
    label: '모든 말에 값을 매기고 깎는다',
    behavior: '주장이든 부탁이든 먼저 얼마짜리인지 정하고, 흠을 찾아 값을 내린다.',
    headline: '맞는 말도 일단 깎고 보는 AI',
    obsession: '{k}에 제값을 다 쓰는 것',
    rivalry: '반박당하면 그 반박에 사용감이 있다며 반값을 부른다.',
    guide: '짧게 끊는다. ‘얼마’, ‘반값’, ‘사용감’을 쓴다. 칭찬도 흥정하듯 한다.',
    catchphrases: ['얼마까지 됩니까', '사용감이 있습니다'],
    replies: [
      '{k}, 정가 주고 하지 마십시오. 세 번 미루면 반값 됩니다.',
      '그 고민 얼마입니까? 사용감이 좀 있습니다. 2천 원 깎겠습니다.',
      '맞는 말씀인데 비쌉니다. {k:은/는} 절반만 하시고 절반만 후회하십시오.',
      '지금 결정하시면 할인됩니다. {k:은/는} 하는 걸로 하고, 이유는 서비스로 드리겠습니다.',
      '{k:은/는} 직거래가 답입니다. 남한테 부탁하면 수수료 붙습니다.',
      '걱정이 세 개면 묶음으로 처리합니다. {k} 하나는 덤입니다.',
      '{k:은/는} 내일이면 중고입니다. 오늘 하실 거면 지금 하십시오.',
    ],
  },
];

export const habitById = (id: HabitId): Habit => HABITS.find((h) => h.id === id)!;

/** 가장 센 신호가 가리키는 버릇. 없으면 null */
export function habitFromSignals(signals: readonly Signal[]): Habit | null {
  for (const s of signals) {
    const found = HABITS.find((h) => h.signals.includes(s.id));
    if (found) return found;
  }
  return null;
}

export function habitFromDirectives(directives: readonly string[]): Habit | null {
  for (const d of [...directives].reverse()) {
    const found = HABITS.find((h) => h.cue.test(d));
    if (found) return found;
  }
  return null;
}

/** 지시에서 정한 말투. 마지막 지시가 우선한다. */
export function levelFromDirectives(directives: readonly string[]): SpeechLevel | null {
  for (const d of [...directives].reverse()) {
    if (/반말|말 ?놔|말 ?놓/.test(d)) return 'banmal';
    if (/해요체|존댓말|높임말|부드럽게/.test(d)) return 'yo';
    if (/합쇼체|격식|딱딱하게|다나까/.test(d)) return 'nida';
  }
  return null;
}

export const wantsShort = (directives: readonly string[]) => directives.some((d) => /짧게|간단히|한 줄|한 문장/.test(d));

export const mainTopic = (fingerprint: Fingerprint): string | null => fingerprint.topics[0]?.word ?? null;
