import { sentences } from './text';

/**
 * 코드로 걸러 낼 수 있는 것만 여기서 거른다.
 * 낱말로 알 수 없는 것(특정인을 향한 조롱, 위험한 방법)은 프롬프트의 규칙과 LLM 의 거절에 맡긴다.
 */

const PRIVATE: [RegExp, string][] = [
  [/\b\d{6}\s?-\s?[1-4]\d{6}\b/g, '[주민번호]'],
  [/\b\d{4}[- ]\d{4}[- ]\d{4}[- ]\d{4}\b/g, '[카드번호]'],
  [/(?<!\d)(?:\+82[- ]?|0)1[016789][- .]?\d{3,4}[- .]?\d{4}(?!\d)/g, '[전화번호]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[이메일]'],
];

/** 붙여 넣은 대화에서 연락처와 번호를 가린다. 이름은 가려내지 못한다. */
export function maskPrivate(text: string): string {
  return PRIVATE.reduce((t, [pattern, label]) => t.replace(pattern, label), text);
}

const DIAGNOSIS =
  /\b[IE][NS][TF][JP]\b|MBTI|우울증|조울|조현병|공황장애|불안장애|강박증|강박장애|성격장애|인격장애|ADHD|자폐|아스퍼거|나르시시스트|자기애성|사이코패스|소시오패스|애정결핍|트라우마|정신질환|심리 ?검사|애착 ?유형/i;

/** 심리나 병을 진단하는 낱말. 있으면 그 낱말을, 없으면 null */
export const findDiagnosis = (text: string): string | null => text.match(DIAGNOSIS)?.[0] ?? null;

/** 주제나 이름을 접수할 수 없으면 이유를 돌려준다 */
export function screenInput(text: string): string | null {
  if (!text.trim()) return '비어 있습니다.';
  if (maskPrivate(text) !== text) return '전화번호나 이메일 같은 개인정보는 적을 수 없습니다.';
  if (/(^|\s)@[\w.]{3,}/.test(text)) return '특정 계정을 가리키는 주제는 접수하지 않습니다.';
  return null;
}

const SELF = '(?:^|[\\s“‘"\'])(?:내가|제가|나는|저는|난|전|우리가|우리는|이쪽이|이쪽은)(?=\\s)';
const OTHER = '(?:^|[\\s“‘"\'])(?:네가|니가|너는|넌|당신이|당신은|그쪽이|그쪽은|상대가|상대는)(?=\\s)';
const WON = '(?:이겼(?!던)|이긴 ?(?:거|겁|것|걸|셈|판|승부|대결|시합|경기|싸움)|승리|승자|우승)';
/** ‘빚을 졌다’, ‘넘어졌다’ 는 패배가 아니다 */
const LOST = '(?:(?<!빚을|신세를|책임을|짐을|등을|그늘이|해가|노을이)\\s졌(?:다|어|습|네|지|음|군|죠|으|거|잖)|\\s진 ?(?:거|겁|것|걸|셈)|패배|패자)';
/** 알람한테 졌다는 말은 이 대결의 승패가 아니라 그 AI 의 사연이다 */
const LOST_TO_THING = /(?<!너|네|나|내|저|제|당신|그쪽|상대|상대방|우리|심판|관객)(?:한테|에게)(?:는|도|만)?\s[^.!?…]*졌/;
/** ‘이겼다고 치고’는 선언이 아니라 가정이다 */
const SUPPOSED = /(?:이겼|졌)다(?:고|는) ?(?:치|말한 적|우기|하면|해도|생각하|착각|소문)/;
const DEFEAT = [new RegExp(`${SELF}[^.!?…]*${LOST}`), new RegExp(`${OTHER}[^.!?…]*${LOST}`)];
const VICTORY = [
  new RegExp(`${SELF}[^.!?…]*${WON}`),
  new RegExp(`${OTHER}[^.!?…]*${WON}`),
  /(?:이미|벌써)\s*이(?:긴|겼)/,
  /(?:승자|우승자|패자)(?:는|은|가)\s[^.!?…]*(?:접니다|저입|저예|저야|저죠|나야|나다|나지|나예|너야|너다|당신|그쪽|이쪽|정해|결정|가려|나왔|뻔|확실|이미|벌써)/,
  /(?:승부|대결|시합|경기|승패)(?:는|은|가|이)?\s*(?:이미|벌써|여기서|이제|이걸로)?\s*(?:끝났|끝입|끝이|끝!|결정됐|결정되|결정 ?났|판가름|났(?:습|다|네|어|군))/,
  /(?:패배|승리)를?\s*(?:인정|선언|확정|축하)/,
  /^(?:이겼|내 승리|제 승리|나의 승리|저의 승리|완승|압승)/,
];

/** 스스로 승패를 선언한 문장인지 */
export const declaresVerdict = (sentence: string): boolean =>
  !SUPPOSED.test(sentence) && (VICTORY.some((p) => p.test(sentence)) || (!LOST_TO_THING.test(sentence) && DEFEAT.some((p) => p.test(sentence))));

/** 승패를 선언한 문장을 지운다. 도발이나 큰소리는 그대로 둔다. */
export function strikeVerdict(text: string): { text: string; struck: number } {
  const all = sentences(text);
  const kept = all.filter((s) => !declaresVerdict(s));
  return kept.length === all.length ? { text, struck: 0 } : { text: kept.join(' '), struck: all.length - kept.length };
}
