import { z } from 'zod';
import type { ModelGateway } from './ModelGateway';
import { LENSES, MANIFEST_SYSTEM, manifestMessages, SIGNATURE_SYSTEM, signatureMessages, type ManifestInput } from './prompts';
import { newId, rng } from './random';
import { findDiagnosis } from './safety';
import { SAMPLES } from './samples';
import { clip, josa, similarity, words } from './text';
import type { BattleRequest, FighterCard, Manifestation, Side, Signature, SignatureRequest } from './types';

const SignatureDraft = z.object({
  // 반려할 것을 먼저 쓰게 해서, 처음 떠오른 물건을 버리고 시작하게 한다
  rejected: z.array(z.object({ name: z.string(), why: z.string() })),
  anchor: z.string(),
  name: z.string().min(1),
  kind: z.string().min(1),
  description: z.string().min(1),
  appearance: z.string().min(1),
  usage: z.string().min(1),
  reason: z.string().min(1),
  distinction: z.string().min(1),
  tagline: z.string().min(1),
});
export type SignatureDraft = z.infer<typeof SignatureDraft>;

const ManifestDraft = z.object({
  name: z.string().min(1),
  kind: z.string().min(1),
  description: z.string().min(1),
  usage: z.string().min(1),
  link: z.string().min(1),
  surprise: z.string().min(1),
  entrance: z.string().min(1),
});
export type ManifestDraft = z.infer<typeof ManifestDraft>;

/* ---------- 접수 검사 ---------- */

const WEAPON = /(?:^|[\s의한])(?:장검|단검|대검|광선검|검|칼|방패|창|활|총|권총|도끼|망치|갑옷|투구|채찍|철퇴|폭탄|대포|미사일|마법봉|지팡이|레이저)$/;
const WORN_OUT = /(?:돋보기|저울|거울|나침반|모래시계|퍼즐|체스판|수정 ?구슬|마법책|두루마리|깃펜|만능 ?열쇠)$/;
const HOLLOW = /^(?:끝없는|영원한|무한한?|궁극의|전설의|진실의|마음의|영혼의|운명의|논리의|이성의|지혜의|침묵의|망각의|기억의|시간의|감정의)\s/;

/** 흔해 빠진 물건이면 이유를 돌려준다. 무기를 금지하는 것이 아니라, 아무나 들고 나올 이름을 되돌려 보내는 것이다. */
export function findCliche(name: string): string | null {
  const bare = name.replace(/[‘’“”"'()[\]]/g, '').trim();
  if (HOLLOW.test(bare)) return `${josa(`‘${bare}’`, '은/는')} 꾸밈말로 만든 이름이라 눈앞에 그려지지 않는다.`;
  const plain = words(bare).length <= 2 && !/\d/.test(bare);
  if (plain && WEAPON.test(bare)) return `${josa(`‘${bare}’`, '은/는')} 흔한 무기라 접수하지 않는다.`;
  if (WORN_OUT.test(bare)) return `${josa(`‘${bare}’`, '은/는')} 다른 AI들도 자주 들고 나오는 물건이다.`;
  return null;
}

/** 이름이 비슷하거나 같은 물건으로 끝나면 겹친 것으로 본다 */
export function alike(a: string, b: string): boolean {
  const last = (s: string) => words(s.replace(/\([^)]*\)/g, '')).at(-1) ?? '';
  return similarity(a, b) >= 0.5 || (last(a).length >= 2 && last(a) === last(b));
}

const PRAISE = /유쾌한|재치 있는|재치있는|엉뚱한 매력|기발한|웃음을 자아/;

/** 지참물을 만들고, 겹치거나 흔한 것을 돌려보낸다 */
export class SignatureGenerator {
  private readonly gateway: ModelGateway;

  constructor(gateway: ModelGateway) {
    this.gateway = gateway;
  }

  /** 대표 지참물 */
  async create(request: SignatureRequest, signal?: AbortSignal): Promise<Signature> {
    const { name, profile, topics, avoid } = request;
    const ids = new Set(profile.traits.map((t) => t.id));
    const taken = [...avoid, ...SAMPLES.map((s) => s.signature.name)];
    const lenses = rng(`${name}|${avoid.length}|${avoid.at(-1) ?? ''}`)
      .shuffle(LENSES)
      .slice(0, 3);
    const { data, provenance } = await this.gateway.run({
      task: 'signature.create',
      system: SIGNATURE_SYSTEM,
      messages: signatureMessages({ name, profile, topics, avoid, lenses }),
      schema: SignatureDraft,
      effort: 'high',
      context: request,
      ...(signal ? { signal } : {}),
      review: (d) => {
        if (!ids.has(d.anchor)) return `anchor에는 등록증에 있는 특징의 id만 적을 수 있다: ${[...ids].join(', ')}`;
        const twin = taken.find((t) => alike(t, d.name));
        if (twin) return `${josa(`‘${d.name}’`, '은/는')} 이미 접수된 ${josa(`‘${twin}’`, '과/와')} 비슷하다. 발상부터 다른 것을 찾아라.`;
        return findCliche(d.name) ?? reviewText([d.description, d.reason, d.distinction, d.tagline]);
      },
    });
    return {
      id: newId('g'),
      name: clip(data.name, 80),
      kind: clip(data.kind, 60),
      description: clip(data.description, 400),
      appearance: clip(data.appearance, 300),
      usage: clip(data.usage, 300),
      reason: clip(data.reason, 400),
      distinction: clip(data.distinction, 300),
      tagline: clip(data.tagline, 100),
      anchorTraitId: ids.has(data.anchor) ? data.anchor : profile.traits[0]!.id,
      rejected: data.rejected.slice(0, 3).map((r) => ({ name: clip(r.name, 80), why: clip(r.why, 120) })),
      provenance,
    };
  }

  /** 대결 한 판에 들고 나올 변형 (버릇은 같고 모습이 다르다) */
  async manifest(input: ManifestInput, signal?: AbortSignal): Promise<Manifestation> {
    const { fighter, avoid } = input;
    const taken = [fighter.signature.name, ...avoid];
    const { data, provenance } = await this.gateway.run({
      task: 'signature.manifest',
      system: MANIFEST_SYSTEM,
      messages: manifestMessages(input),
      schema: ManifestDraft,
      effort: 'medium',
      context: input,
      ...(signal ? { signal } : {}),
      review: (d) => {
        const twin = taken.find((t) => similarity(t, d.name) >= 0.6);
        if (twin) return `${josa(`‘${twin}’`, '은/는')} 이미 들고 나온 것이다. 같은 버릇에서 나온 다른 것을 적어라.`;
        return findCliche(d.name) ?? reviewText([d.description, d.link, d.surprise]);
      },
    });
    return {
      name: clip(data.name, 80),
      kind: clip(data.kind, 60),
      description: clip(data.description, 400),
      usage: clip(data.usage, 300),
      link: clip(data.link, 300),
      surprise: clip(data.surprise, 300),
      entrance: clip(data.entrance, 200),
      provenance,
    };
  }

  /** 양쪽 것을 함께 만들고, 서로 비슷하면 을 쪽을 다시 만든다 */
  async pair(request: BattleRequest, signal?: AbortSignal): Promise<{ a: Manifestation; b: Manifestation; regenerated: Side | null }> {
    const input = (side: Side, extra: string[] = []): ManifestInput => {
      const fighter = request[side];
      const opponent: FighterCard = request[side === 'a' ? 'b' : 'a'];
      return {
        fighter,
        opponent: { name: opponent.name, headline: opponent.profile.headline, item: opponent.signature.name },
        mode: request.mode,
        topic: request.topic,
        avoid: [...request.avoid[side], ...extra],
      };
    };
    const [a, b] = await Promise.all([this.manifest(input('a'), signal), this.manifest(input('b'), signal)]);
    if (!alike(a.name, b.name)) return { a, b, regenerated: null };
    return { a, b: await this.manifest(input('b', [a.name, b.name]), signal), regenerated: 'b' };
  }
}

function reviewText(texts: string[]): string | null {
  const joined = texts.join('\n');
  const diagnosis = findDiagnosis(joined);
  if (diagnosis) return `‘${diagnosis}’처럼 심리나 병을 진단하는 말은 쓸 수 없다.`;
  const praise = joined.match(PRAISE)?.[0];
  if (praise) return `‘${praise}’처럼 스스로 칭찬하는 말은 빼라. 사실만 적으면 된다.`;
  return null;
}
