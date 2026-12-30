import { SIGNATURE_LIMITS } from './PersonaService';
import { maskPrivate } from './safety';
import { inert, quotesFrom, repeats } from './text';
import { MODES } from './BattleModeEngine';
import { ResultService } from './ResultService';
import { FighterCardSchema, ORIGIN_NOTE, type BattleRecord, type ChatLine, type FighterCard, type Provenance, type Side } from './types';

/* ---------- 카드에 담을 것 고르기 ---------- */

/** 카드에 들어가는 항목 하나. 공유하기 전에 사용자에게 모두 보여 준다. */
export interface CardField {
  key: string;
  label: string;
  text: string;
  /** 빼면 대결을 할 수 없는 항목 */
  required: boolean;
  /** 이대로는 내보낼 수 없는 이유 */
  problem?: string;
}

const SIGNATURE_LABELS: Record<keyof typeof SIGNATURE_LIMITS, string> = {
  name: '지참물 이름',
  kind: '지참물 종류',
  description: '지참물 설명',
  appearance: '생김새',
  usage: '쓰는 방법',
  reason: '들고 나온 이유',
  distinction: '비슷한 AI와 다른 점',
  tagline: '지참물 한 줄 소개',
};

/** 나눈 대화를 옮긴 글인지. 사용자가 한 말은 한마디만 통째로 들어가도 걸러 낸다. */
const copied = (text: string, talk: readonly ChatLine[]) =>
  quotesFrom(
    text,
    talk.map((l) => l.text),
  ) || talk.some((l) => l.role === 'user' && repeats(text, l.text));

/**
 * 카드에 들어갈 항목을 빠짐없이 늘어놓고, 원본 대화를 옮긴 글이나 연락처가 있으면 표시한다.
 * talk 는 사용자가 나눈 대화와 붙여 넣은 글이다.
 */
export function cardFields(card: FighterCard, talk: readonly ChatLine[]): CardField[] {
  const { profile, signature } = card;
  const fields: Omit<CardField, 'problem'>[] = [
    { key: 'name', label: '이름', text: card.name, required: true },
    { key: 'intro', label: '소개', text: card.intro, required: false },
    { key: 'headline', label: '한 줄 요약', text: profile.headline, required: true },
    { key: 'speechGuide', label: '말투', text: profile.speechGuide, required: true },
    { key: 'catchphrases', label: '입버릇', text: profile.catchphrases.join(' / '), required: false },
    { key: 'obsession', label: '그냥 못 넘어가는 것', text: profile.obsession, required: true },
    { key: 'rivalry', label: '반박당하면', text: profile.rivalry, required: true },
    { key: 'relationship', label: '주인', text: profile.relationship, required: false },
    ...profile.traits.flatMap((t) => {
      const root = t.id === signature.anchorTraitId;
      return [
        { key: `trait:${t.id}`, label: root ? '행동 습관 (지참물의 뿌리)' : '행동 습관', text: `${t.label}. ${t.behavior}`, required: root },
        { key: `evidence:${t.id}`, label: `근거 (${t.label})`, text: t.evidence, required: false },
      ];
    }),
    ...(Object.keys(SIGNATURE_LABELS) as (keyof typeof SIGNATURE_LABELS)[]).map((key) => ({ key: `item:${key}`, label: SIGNATURE_LABELS[key], text: signature[key], required: true })),
    { key: 'item:rejected', label: '반려된 지참물', text: signature.rejected.map((r) => `${r.name}: ${r.why}`).join(' / '), required: false },
  ];
  return fields
    .filter((f) => f.text)
    .map((f) => {
      if (maskPrivate(f.text) !== f.text) return { ...f, problem: '연락처나 번호가 들어 있습니다.' };
      if (copied(f.text, talk)) return { ...f, problem: '나눈 대화를 그대로 옮긴 부분이 있습니다.' };
      return f;
    });
}

/** 누가 썼는지만 남긴다. 걸린 시간과 비용은 만든 사람의 일이다. */
const bare = ({ mode, provider, model, at }: Provenance): Provenance => ({ mode, provider, model, at, latencyMs: 0, attempts: 0 });

/** 사용자가 뺀 항목을 비운 카드. 고친 흔적과 기록용 정보는 넣지 않는다. */
export function pickCard(card: FighterCard, excluded: ReadonlySet<string>): FighterCard {
  const { profile, signature } = card;
  const without = (key: string, text: string) => (excluded.has(key) ? '' : text);
  return {
    ...card,
    intro: without('intro', card.intro),
    profile: {
      ...profile,
      catchphrases: excluded.has('catchphrases') ? [] : profile.catchphrases,
      relationship: without('relationship', profile.relationship),
      traits: profile.traits
        .filter((t) => t.id === signature.anchorTraitId || !excluded.has(`trait:${t.id}`))
        .map(({ signal: _, ...t }) => ({ ...t, evidence: without(`evidence:${t.id}`, t.evidence) })),
      locks: [],
      dropped: [],
      provenance: bare(profile.provenance),
    },
    signature: { ...signature, rejected: excluded.has('item:rejected') ? [] : signature.rejected, provenance: bare(signature.provenance) },
  };
}

/* ---------- 카드 코드 ---------- */

const PREFIX = 'PC1.';
const MAX_CODE = 24_000;
const MAX_JSON = 80_000;

export class CardError extends Error {}

async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return new Uint8Array(await new Blob(chunks).arrayBuffer());
    size += value.length;
    if (size > MAX_JSON) {
      await reader.cancel();
      throw new CardError('카드가 너무 큽니다.');
    }
    chunks.push(value);
  }
}

const toBase64Url = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

/** 카드를 복사해 보낼 수 있는 글로 바꾼다 */
export async function encodeCard(card: FighterCard): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(FighterCardSchema.parse(card)));
  return PREFIX + toBase64Url(await through(json, new CompressionStream('deflate')));
}

/** 받은 글에서 카드를 찾아 읽는다. 앞뒤에 다른 말이 있어도 된다. */
export async function decodeCard(text: string): Promise<FighterCard> {
  const code = text.match(/PC1\.([A-Za-z0-9_-]+)/)?.[1];
  if (!code) throw new CardError('카드 코드가 없습니다. ‘PC1.’으로 시작하는 글을 통째로 붙여 넣어 주세요.');
  if (code.length > MAX_CODE) throw new CardError('카드가 너무 큽니다.');
  let data: unknown;
  try {
    const json = new TextDecoder().decode(await through(fromBase64Url(code), new DecompressionStream('deflate')));
    data = JSON.parse(json, (_key, value: unknown) => (typeof value === 'string' ? inert(value) : value));
  } catch (error) {
    if (error instanceof CardError) throw error;
    throw new CardError('카드 코드가 중간에 잘렸거나 바뀌었습니다. 처음부터 끝까지 다시 복사해 주세요.');
  }
  const card = FighterCardSchema.safeParse(data);
  if (!card.success || !card.data.profile.traits.length || !/^[a-z0-9]+$/.test(card.data.id)) throw new CardError('PERSONA CLASH 카드가 아닙니다.');
  if (cardFields(card.data, []).some((f) => f.problem)) throw new CardError('카드에 연락처나 번호가 적혀 있어서 받지 않습니다. 보낸 사람에게 지우고 다시 보내 달라고 하세요.');
  return pickCard(card.data, new Set());
}

/* ---------- 장면 ---------- */

/** 남에게 보여 줄 장면. 그림과 글이 같은 내용을 쓴다. */
export interface Scene {
  title: string;
  /** 앞사람의 말과 그것을 받은 말. 지참물이면 신고 내용 */
  slips: { side: Side; id: string; name: string; label: string; hand: string; notes: string[]; lead: boolean }[];
  foot: string[];
  origin: string;
}

const inParens = (text: string) => (text ? [`(${text})`] : []);

/** key 는 Turn.id 또는 'item-a', 'item-b'. 대사는 바로 앞사람의 말과 함께 담아야 왜 웃긴지 안다. */
export function sceneOf(record: BattleRecord, key: string): Scene | null {
  const origin = ORIGIN_NOTE[ResultService.origin(record) ?? 'live'];
  const items = ResultService.sides.flatMap((side) => (record.items[side] ? [`${record[side].name}의 지참물: ${record.items[side].name}`] : []));
  const title = record.topic;
  const side = key === 'item-a' ? 'a' : key === 'item-b' ? 'b' : null;
  if (side) {
    const item = record.items[side];
    if (!item) return null;
    const { id, name } = record[side];
    return { title, slips: [{ side, id, name, label: '지참물', hand: item.name, notes: [item.description, item.link], lead: true }], foot: [`${MODES[record.mode].name}에 들고 나온 물건`], origin };
  }
  const at = record.turns.findIndex((t) => t.id === key);
  if (at < 0) return null;
  const slips = record.turns.slice(Math.max(0, at - 1), at + 1).map((t) => {
    const { id, name } = record[t.side];
    return { side: t.side, id, name, label: t.move, hand: t.speech, notes: inParens(t.action), lead: t.id === key };
  });
  return { title, slips, foot: items, origin };
}

/** 대표 지참물 신고서를 장면으로 만든다 */
export const signatureScene = ({ id, name, signature }: Pick<FighterCard, 'id' | 'name' | 'signature'>): Scene => ({
  title: '지참물신고서',
  slips: [{ side: 'a', id, name, label: signature.kind, hand: signature.name, notes: [signature.reason], lead: true }],
  foot: [signature.tagline],
  origin: ORIGIN_NOTE[signature.provenance.mode],
});

export const sceneText = ({ title, slips, foot, origin }: Scene): string =>
  [`[PERSONA CLASH] ${title}`, ...slips.map((s) => [`${s.name} 「${s.label}」`, s.hand, ...s.notes].join('\n')), [...foot, origin].join('\n')].join('\n\n');
