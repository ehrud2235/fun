/** 한글 문장을 다루는 도구 모음 */

const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;
const CLOSERS = /['"’”」』>)\]\s]+$/;

const isHangul = (ch: string) => {
  const c = ch.charCodeAt(0);
  return c >= HANGUL_FIRST && c <= HANGUL_LAST;
};

/** 마지막 글자의 받침 번호. 받침이 없으면 0, ㄹ 받침은 8 */
function finalConsonant(word: string): number {
  const ch = word.replace(CLOSERS, '').slice(-1);
  if (!ch) return 0;
  if (isHangul(ch)) return (ch.charCodeAt(0) - HANGUL_FIRST) % 28;
  if (/[0-9]/.test(ch)) return { '0': 21, '1': 8, '3': 16, '6': 1, '7': 8, '8': 8 }[ch] ?? 0;
  if (/[a-z]/i.test(ch)) return { l: 8, r: 8, m: 16, n: 4 }[ch.toLowerCase()] ?? 0;
  return 0;
}

type JosaPair =
  | '은/는'
  | '이/가'
  | '을/를'
  | '과/와'
  | '으로/로'
  | '이나/나'
  | '이라/라'
  | '이라고/라고'
  | '이라는/라는'
  | '이라니/라니'
  | '이야/야'
  | '이에요/예요'
  | '이었/였';

/** 낱말 뒤에 받침에 맞는 조사를 붙인다. josa('라면', '은/는') → '라면은' */
export function josa(word: string, pair: JosaPair): string {
  const [withFinal, without] = pair.split('/') as [string, string];
  const final = finalConsonant(word);
  if (pair === '으로/로') return word + (final && final !== 8 ? withFinal : without);
  return word + (final ? withFinal : without);
}

/** 화면과 집계에 쓰는 문장 단위. 마침표가 없는 채팅체는 줄 단위로 본다. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…~])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

export function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+(?:[.\-:][\p{N}]+)*/gu) ?? [];
}

/** 최대 길이를 넘으면 문장 끝에서, 안 되면 글자에서 자른다 */
export function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max);
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('? '), head.lastIndexOf('! '), head.lastIndexOf('… '));
  if (end >= max * 0.4) return head.slice(0, end + 1);
  return head.slice(0, max - 1).trimEnd() + '…';
}

const normalize = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function shingles(text: string, size: number): Set<string> {
  const flat = normalize(text);
  const out = new Set<string>();
  for (let i = 0; i + size <= flat.length; i++) out.add(flat.slice(i, i + size));
  return out;
}

/** 두 이름이 얼마나 비슷한지 0~1 (두 글자 조각의 겹침) */
export function similarity(a: string, b: string): number {
  if (normalize(a) === normalize(b)) return 1;
  const x = shingles(a, 2);
  const y = shingles(b, 2);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const s of x) if (y.has(s)) shared++;
  return (2 * shared) / (x.size + y.size);
}

/** source 의 글을 그대로 옮긴 부분이 target 에 있는지. 띄어쓰기와 문장부호는 무시한다. */
export function quotesFrom(target: string, sources: Iterable<string>, length = 12): boolean {
  const pieces = shingles(target, length);
  if (!pieces.size) return false;
  for (const source of sources) {
    const flat = normalize(source);
    for (let i = 0; i + length <= flat.length; i++) if (pieces.has(flat.slice(i, i + length))) return true;
  }
  return false;
}

/** source 의 한 문장이 통째로 target 에 있는지. 짧은 말은 우연히도 겹치므로 보지 않는다. */
export function repeats(target: string, source: string, shortest = 7): boolean {
  const flat = normalize(target);
  return sentences(source).some((s) => normalize(s).length >= shortest && flat.includes(normalize(s)));
}

/** 남이 쓴 글이 프롬프트의 <자료> 칸을 빠져나가지 못하게, 한 줄로 펴고 꺾쇠를 바꾼다 */
export const inert = (text: string): string => text.replace(/\s+/g, ' ').replaceAll('<', '‹').replaceAll('>', '›');

/* ---------- 낱말 뽑기 ---------- */

const JOSA_LONG = ['에서는', '에서도', '에는', '에도', '엔', '으로는', '한테는', '이라는', '이라서', '라서', '에서', '에게', '한테', '으로', '까지', '부터', '처럼', '보다', '이랑', '하고', '이라도', '마다', '밖에'];
/** 낱말의 일부일 때가 드물어 보이면 바로 떼는 조사 */
const JOSA_SAFE = new Set(['은', '는', '을', '를', '의', '에', '와', '과', '가', '이', '만']);
/** 다른 모양이 함께 나올 때만 떼는 조사 */
const JOSA_RISKY = new Set(['도', '로', '랑', '나', '야']);
const NEEDS_FINAL = new Set(['은', '을', '과', '이']);
const NEEDS_NO_FINAL = new Set(['는', '를', '와', '가', '로', '랑', '나', '야']);
/** 고양이, 떡볶이, 옷걸이처럼 원래 '이' 로 끝나는 낱말 */
const ENDS_IN_I = /(양이|랑이|린이|볶이|잡이|팡이|숭이|팽이|북이|뚝이|걸이|꽂이|돌이|둥이|쟁이|장이|덩이|송이|멍이|높이|깊이|길이|넓이|놀이|먹이|차이|사이|아이|나이)$/;

const STOPWORDS = new Set(
  (
    '나 너 내 네 저 제 그 이 거 것 수 때 말 일 뭐 왜 좀 더 안 못 잘 다 또 막 딱 참 꼭 한 두 세 할 될 된 해 돼 둘 셋 ' +
    '그거 이거 저거 그게 이게 저게 그건 이건 저건 뭔가 뭘까 무슨 어떤 어떻게 어디 언제 누구 누가 얼마나 여기 거기 저기 이런 그런 저런 이렇게 그렇게 저렇게 ' +
    '정도 진짜 정말 너무 그냥 다시 계속 많이 조금 약간 아주 매우 완전 항상 자주 가끔 이미 아직 벌써 바로 먼저 일단 우선 결국 사실 솔직히 혹시 만약 아마 ' +
    '마지막 남은 한번 오늘 내일 어제 지금 이제 아까 요즘 나중 다음 이번 저번 지난번 그때 하루 매일 시간 ' +
    '근데 그리고 그래서 그런데 하지만 그럼 그러면 그러니까 그래도 그래 그치 아니 아뇨 네네 넵 응 음 어 오 와 헐 맞아 좋아 싫어 ' +
    '우리 당신 자기 사람 생각 얘기 이야기 말씀 문제 경우 부분 느낌 마음 기분 이유 방법 대답 질문 답장 하나 가지 번째 전부 모두 모든 ' +
    '상대 그대로 전에 후에 앞에 뒤에 안에 밖에 위에 밑에 속에 중에 옆에 뒤로 앞으로 아래 방금 만큼 오래 동안 덕분 대신 제가 저한테 나한테 그쪽 분들 분은 분이 분께 이쪽 저쪽 맞는 드린 주신 하신 계신 모르면 ' +
    '있는 없는 같은 하는 한번 해줘 알려줘 해봐 말고 대해 위해 통해 때문 이상 이하 확인 필요 가능 관련 부탁 안녕 고마워 감사 미안 죄송 사용자 좋은 나쁜 많은 작은 예쁜 싫은 높은 낮은 다른 새로운 그걸로 이걸로 거야 건데 건가 인가 뭔데 뭐야 왜냐면 있어 없어 있지 없지 있다 없다 같아 싶어 됐어 했어 했는데 하면 되면 하지 하고 해서 라고 라는 이라고 그걸 이걸 그것 이것'
  ).split(' '),
);

/** 한 글자지만 화제가 되는 낱말 */
const SHORT_NOUNS = new Set('잠 밥 물 술 책 집 꿈 돈 방 옷 빵 약 국 껌 꽃 별 춤 힘 문 불 길 김 떡 콩 똥 땀 살 털 벨 비 눈 차 배 발 손 목 코'.split(' '));

/** 용언으로 끝나는 낱말은 주제어에서 뺀다 */
const VERB_ENDING =
  /([씻먹있없앉읽듣받입하보자가오]고만|(?<![바수판소])다가|^.[라러]서|더니|[려져쳐켜춰봐와줘써]서|니다|니까|세요|네요|어요|아요|해요|예요|에요|지요|나요|까요|래요|대요|게요|거든|잖아|[하되있없않같싶]지|는데|은데|던데|어서|아서|해서|지만|으면|하면|되면|다면|면서|려고|도록|니까|었다|았다|했다|겠다|는다|한다|된다|이다|하다|되다|었어|았어|했어|겠어|어야|아야|해야|춰야|워야|와야|가야|써야|져야|켜야|돼야|볼까|할까|을까|줘요|줘서|봤어|갔어|왔어|먹어|마셔|하자|보자|가자|먹자|놀자|쉬자|해라|어라|아라|구나|군요|더라|다고|냐고|라고|자고|냐|까|죠|[있없하되가오먹자보쓰사타놀나서주받]는|(?<![영단언등문인상연용국숙제])어)$/;

/** 조사를 떼어 본 후보들. 앞에 있을수록 먼저 고른다. */
function stems(token: string): string[] {
  if (token === '불만') return [token];
  for (const j of JOSA_LONG) {
    const rest = token.slice(0, -j.length);
    if (token.endsWith(j) && (rest.length >= 2 || SHORT_NOUNS.has(rest))) return [j.startsWith('이') && ENDS_IN_I.test(`${rest}이`) ? `${rest}이` : rest];
  }
  const last = token.slice(-1);
  const rest = token.slice(0, -1);
  if (SHORT_NOUNS.has(rest) && (JOSA_SAFE.has(last) || JOSA_RISKY.has(last))) return [rest];
  if (rest.length < 2 || (last === '이' && ENDS_IN_I.test(token))) return [token];
  const final = finalConsonant(rest);
  if (NEEDS_FINAL.has(last) && !final) return [token];
  if (NEEDS_NO_FINAL.has(last) && final && !(last === '로' && final === 8)) return [token];
  if (JOSA_SAFE.has(last)) return [rest, token];
  if (JOSA_RISKY.has(last)) return [token, rest];
  return [token];
}

/**
 * 여러 번 나온 주제어를 찾는다. 형태소 분석기를 쓰지 않고,
 * 같은 줄기가 여러 모양으로 나타나는지 보고 조사를 떼어 낸다.
 */
export function topicWords(texts: readonly string[], limit = 8): { word: string; count: number }[] {
  const tokens: string[] = [];
  for (const text of texts) {
    for (const w of words(text)) {
      if ((w.length < 2 && !SHORT_NOUNS.has(w)) || w.length > 10 || STOPWORDS.has(w) || /^[\p{N}ㄱ-ㅎㅏ-ㅣ]/u.test(w)) continue;
      if (VERB_ENDING.test(w) || (w.length > 2 && w.endsWith('다'))) continue;
      if (stems(w).some((s) => STOPWORDS.has(s))) continue;
      tokens.push(w);
    }
  }
  const forms = new Map<string, Set<string>>();
  for (const t of new Set(tokens)) {
    for (const s of stems(t)) {
      if (!forms.has(s)) forms.set(s, new Set());
      forms.get(s)!.add(t);
    }
  }
  const counts = new Map<string, number>();
  for (const t of tokens) {
    const options = stems(t);
    let best = options[0]!;
    for (const s of options) if (forms.get(s)!.size > forms.get(best)!.size) best = s;
    counts.set(best, (counts.get(best) ?? 0) + 1);
  }
  return [...counts]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || b.word.length - a.word.length || a.word.localeCompare(b.word, 'ko'))
    .slice(0, limit);
}

/** 문장에서 화제가 될 만한 낱말 하나. 없으면 null */
export function keyword(text: string): string | null {
  const found = topicWords([text], 12);
  if (!found.length) return null;
  return found.sort((a, b) => b.count - a.count || text.indexOf(a.word) - text.indexOf(b.word))[0]!.word;
}

/** source 에 나온 낱말 가운데 text 가 되받은 것 */
export function echoes(text: string, source: string, exclude: readonly string[] = []): string[] {
  return topicWords([source], 40)
    .map((t) => t.word)
    .filter((w) => text.includes(w) && !exclude.some((x) => x.includes(w) || w.includes(x)));
}

/* ---------- 말투 ---------- */

export type SpeechLevel = 'banmal' | 'yo' | 'nida' | 'eum';

const TAIL = /[\s.!?…~ㅋㅎㅠㅜ^,'"’”)\]]+$/;

/** 문장 끝을 보고 말투를 가린다 */
export function speechLevel(sentence: string): SpeechLevel | null {
  const end = sentence.replace(TAIL, '');
  if (!end || !isHangul(end.slice(-1))) return null;
  if (/(니다|니까|십시오|시오)$/.test(end)) return 'nida';
  if (/(요|죠)$/.test(end)) return 'yo';
  if (/(음|슴|함|임|됨|봄|셈)$/.test(end)) return 'eum';
  if (/(다|어|아|야|지|네|냐|니|게|래|자|까|군|걸|데|해|돼|든|라|대|봐|줘|와|가|나|서|려|져|쳐|켜|써|커|내|애|워|고|만|걸|껄)$/.test(end)) return 'banmal';
  return null;
}

const withFinal = (syllable: string, final: number) => {
  const code = syllable.charCodeAt(0) - HANGUL_FIRST;
  return String.fromCharCode(HANGUL_FIRST + code - (code % 28) + final);
};
/** 'ㅂ니다' 앞에서 ㄹ 이 빠지는 말. 압니다 → 알아 */
const LOST_RIEUL: Record<string, string> = { 압: '알아', 깁: '길어', 듭: '들어', 팝: '팔아', 놉: '놀아', 웁: '울어', 멉: '멀어', 붑: '불어' };

const VOWEL = { a: 0, ae: 1, eo: 4, e: 5, yeo: 6, o: 8, wa: 9, wae: 10, oe: 11, u: 13, wo: 14, eu: 18, i: 20 };

/** 받침 ㅂ 을 떼고 '-아/어' 로 이어지는 꼴로 바꾼다. 합 → 해, 줍 → 줘, 립 → 려 */
function contract(syllable: string): string {
  if (LOST_RIEUL[syllable]) return LOST_RIEUL[syllable];
  const code = syllable.charCodeAt(0) - HANGUL_FIRST;
  const lead = Math.floor(code / 588);
  const vowel = Math.floor((code % 588) / 28);
  if (syllable === '합' || syllable === '하') return '해';
  const next =
    {
      [VOWEL.o]: VOWEL.wa,
      [VOWEL.u]: VOWEL.wo,
      [VOWEL.i]: VOWEL.yeo,
      [VOWEL.eu]: VOWEL.eo,
      [VOWEL.oe]: VOWEL.wae,
    }[vowel] ?? vowel;
  return String.fromCharCode(HANGUL_FIRST + lead * 588 + next * 28);
}

const isBright = (vowel: number) => vowel === VOWEL.a || vowel === VOWEL.o;
/** ㅂ 받침이지만 규칙대로 활용하는 줄기 */
const REGULAR_B = new Set(['입', '잡', '뽑', '씹', '좁', '접', '집', '업', '겁']);

/** 받침이 있는 줄기에 '-아/어' 를 붙인다. 있 → 있어, 좋 → 좋아, 덥 → 더워, 그렇 → 그래 */
function infinitive(syllable: string): string {
  if (syllable === '렇') return '래';
  if (syllable === '떻') return '때';
  if (syllable === '돕') return '도와';
  if (syllable === '듣') return '들어';
  const code = syllable.charCodeAt(0) - HANGUL_FIRST;
  const vowel = Math.floor((code % 588) / 28);
  const final = code % 28;
  if (final === 17 && !REGULAR_B.has(syllable)) return String.fromCharCode(HANGUL_FIRST + code - 17) + '워';
  return syllable + (isBright(vowel) && final !== 20 ? '아' : '어');
}

/** '르' 로 끝나는 줄기. 다르 → 달라, 누르 → 눌러 */
function contractReu(head: string): string {
  const prev = head.slice(-1);
  if (!prev || !isHangul(prev)) return head + '러';
  if (/따$/.test(head)) return head + '라';
  const code = prev.charCodeAt(0) - HANGUL_FIRST;
  if (code % 28 !== 0) return head + '러';
  return head.slice(0, -1) + String.fromCharCode(HANGUL_FIRST + code + 8) + (isBright(Math.floor((code % 588) / 28)) ? '라' : '러');
}

/** 하 → 할게, 깎 → 깎을게 */
function promise(syllable: string): string {
  const code = syllable.charCodeAt(0) - HANGUL_FIRST;
  const final = code % 28;
  if (final === 0) return withFinal(syllable, 8) + '게';
  return syllable + (final === 8 ? '게' : '을게');
}

/** 규칙으로 바꿀 수 없는 높임말 */
const PLAIN: [RegExp, string][] = [
  [/드(세요|십시오)$/, '먹어'],
  [/계(세요|십시오)$/, '있어'],
  [/주무(세요|십시오)$/, '자'],
];

function convertEnd(end: string, level: 'banmal' | 'yo'): string {
  const yo = level === 'yo' ? '요' : '';
  const copula = (noun: string) => (level === 'yo' ? josa(noun, '이에요/예요') : josa(noun, '이야/야'));
  let m: RegExpMatchArray | null;
  if (level === 'banmal') for (const [from, to] of PLAIN) if (from.test(end)) return end.replace(from, to);
  if ((m = end.match(/^(.*)아닙니(다|까)$/s))) return m[1]! + (level === 'yo' ? '아니에요' : '아니야');
  if ((m = end.match(/^(.*)겁니(다|까)$/s))) return m[1]! + (level === 'yo' ? '거예요' : '거야');
  if ((m = end.match(/^(.*)([가-힣])겠습니다$/s)) && !/[좋되알르있없프쁘]/.test(m[2]!)) return m[1]! + promise(m[2]!) + yo;
  if ((m = end.match(/^(.*[가-힣])십니(다|까)$/s))) {
    const stem = m[1]!;
    if (level === 'yo') return `${stem}세요`;
    if (/계$/.test(stem)) return `${stem.slice(0, -1)}있어`;
    if (/으$/.test(stem)) return stem.slice(0, -2) + infinitive(stem.slice(-2, -1));
    if (/르$/.test(stem)) return contractReu(stem.slice(0, -1));
    if (/(^|\s)아$/.test(stem)) return `${stem}라`.replace(/아라$/, '알아');
    return /이$/.test(stem) ? copula(stem.slice(0, -1)) : stem.slice(0, -1) + contract(stem.slice(-1));
  }
  if ((m = end.match(/^(.*(?:보|쓰|붙|움직|줄|높|섞|쌓|모))입니(다|까)$/s))) return `${m[1]}여${yo}`;
  if ((m = end.match(/^(.*)입니(다|까)$/s))) return copula(m[1]!);
  if ((m = end.match(/^(.*)릅니(다|까)$/s))) return contractReu(m[1]!) + yo;
  if ((m = end.match(/^(.*)([가-힣])습니(다|까)$/s))) return m[1]! + infinitive(m[2]!) + yo;
  if ((m = end.match(/^(.*)([가-힣])니(다|까)$/s)) && (m[2]!.charCodeAt(0) - HANGUL_FIRST) % 28 === 17) return m[1]! + contract(m[2]!) + yo;
  if ((m = end.match(/^(.*)([가-힣])(십시오|세요)$/s))) {
    const [, head, stem] = m as unknown as [string, string, string];
    if (level === 'yo') return stem === '으' ? `${head}으세요` : `${head}${stem}세요`;
    if (stem === '으') return head.slice(0, -1) + infinitive(head.slice(-1));
    return head + contract(stem);
  }
  if (level === 'banmal') {
    if ((m = end.match(/^(.*)(이에요|예요)$/s))) return copula(m[1]!);
    if ((m = end.match(/^(.*)죠$/s))) return `${m[1]}지`;
    if ((m = end.match(/^(.*[가-힣])요$/s))) return m[1]!;
  }
  return end;
}

/** 문장 가운데 남은 높임말을 낮춘다 */
const BANMAL_WORDS: [RegExp, string | ((whole: string, ...groups: string[]) => string)][] = [
  [/죄송합니다만|송구합니다만/g, '미안한데'],
  [/외람된 말씀입니다만|외람되지만/g, '이런 말 하기는 좀 그런데'],
  [/사과드(?:려|릴게)/g, '사과할게'],
  [/사과드리/g, '사과하'],
  [/감사드려/g, '고마워'],
  [/감사해/g, '고마워'],
  [/죄송해|송구해/g, '미안해'],
  [/죄송/g, '미안'],
  [/(^|[\s'"‘“(])저는/g, '$1나는'],
  [/(^|[\s'"‘“(])제가/g, '$1내가'],
  [/(^|[\s'"‘“(])저도/g, '$1나도'],
  [/(^|[\s'"‘“(])제 /g, '$1내 '],
  [/저희/g, '우리'],
  [/(^|\s)저(?=에게|한테|라서|랑|보다| 이만| 혼자| 주)/g, '$1나'],
  [/(말씀|부탁)드린/g, (_, noun) => `${noun === '말씀' ? '말' : noun}한`],
  [/말씀드렸/g, '말했'],
  [/말씀드려/g, '말할게'],
  [/말씀/g, '말'],
  [/주무셨/g, '잤'],
  [/드셨/g, '먹었'],
  [/드시/g, '먹'],
  [/들으셨/g, '들었'],
  [/하셨/g, '했'],
  [/하셔/g, '해'],
  [/하신/g, '한'],
  [/하실/g, '할'],
  [/드실/g, '먹을'],
  [/아시게/g, '알게'],
  [/아셨/g, '알았'],
  [/주신/g, '준'],
  [/안 계시/g, '없으'],
  [/계시(?=면|려)/g, '있으'],
  [/계신/g, '있는'],
  [/계셨/g, '있었'],
  [/([가-힣])으셔/g, (_, stem) => infinitive(stem!)],
  [/([가-힣])셔/g, (_, stem) => contract(stem!)],
  [/([가나오])셨/g, (_, stem) => withFinal(contract(stem!), 20)],
  [/이셨/g, '이었'],
  [/으실/g, '을'],
  [/([가-힣])실(?= (?:때|거|것|생각))/g, (_, stem) => withFinal(stem!, 8)],
  [/([가-힣])신(?= (?:말|한숨))/g, (_, stem) => withFinal(stem!, 4)],
  [/으시는/g, '는'],
  [/([가-힣])시(?=는|면|고|겠)/g, '$1'],
  [/하시/g, '하'],
  [/보신/g, '본'],
  [/드린/g, '준'],
  [/드리/g, '주'],
  [/드릴/g, '줄'],
  [/드려/g, '줘'],
  [/드렸/g, '줬'],
];

/**
 * 합쇼체로 쓴 문장을 해요체나 반말로 바꾼다. Mock 문장에만 쓴다.
 * 실제 LLM 의 대사는 손대지 않는다.
 */
export function toLevel(text: string, level: SpeechLevel | 'mixed'): string {
  if (level !== 'banmal' && level !== 'yo') return text;
  return text
    .split(/((?<=[.!?…~])\s+|\(|(?<=니[까다]),\s)/)
    .map((part) => {
      const tail = part.match(TAIL)?.[0] ?? '';
      const body = part.slice(0, part.length - tail.length);
      if (!body) return part;
      let next = convertEnd(body, level);
      if (level === 'banmal') for (const [from, to] of BANMAL_WORDS) next = next.replace(from, to as string);
      return next + tail;
    })
    .join('');
}
