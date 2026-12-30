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
