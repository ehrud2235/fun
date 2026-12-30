import { z } from 'zod';
import type { ModelGateway } from './ModelGateway';
import { PersonaFingerprintEngine } from './PersonaFingerprintEngine';
import { PROFILE_SYSTEM, profileMessages } from './prompts';
import { newId } from './random';
import { findDiagnosis } from './safety';
import { clip, quotesFrom, similarity } from './text';
import {
  LIMITS,
  TraitCategorySchema,
  type ChatLine,
  type FighterCard,
  type Persona,
  type PersonaProfile,
  type ProfileRequest,
  type Signature,
  type Trait,
} from './types';

const ProfileDraft = z.object({
  headline: z.string().min(1),
  speechGuide: z.string().min(1),
  catchphrases: z.array(z.string()),
  obsession: z.string().min(1),
  relationship: z.string().min(1),
  rivalry: z.string().min(1),
  traits: z
    .array(
      z.object({
        category: TraitCategorySchema,
        label: z.string().min(1),
        behavior: z.string().min(1),
        evidence: z.string().min(1),
        signal: z.string(),
      }),
    )
    .min(1),
});
export type ProfileDraft = z.infer<typeof ProfileDraft>;

export const MAX_TRAITS = 8;
/** 특징 이름이 이만큼 비슷하면 같은 특징으로 본다 */
const SAME_TRAIT = 0.55;

/** 프로필을 새로 뽑는다. LLM 이 해석하고, 횟수와 잠긴 항목은 코드가 지킨다. */
export class PersonaService {
  private readonly gateway: ModelGateway;

  constructor(gateway: ModelGateway) {
    this.gateway = gateway;
  }

  async profile(request: ProfileRequest, signal?: AbortSignal): Promise<PersonaProfile> {
    const fingerprint = PersonaFingerprintEngine.analyze(request.lines);
    const raw = request.lines.map((l) => l.text);
    const { data, provenance } = await this.gateway.run({
      task: 'persona.profile',
      system: PROFILE_SYSTEM,
      messages: profileMessages(request, fingerprint),
      schema: ProfileDraft,
      effort: 'medium',
      context: { request, fingerprint },
      ...(signal ? { signal } : {}),
      review: (draft) => reviewDraft(draft, raw),
    });
    const known = new Set(fingerprint.signals.map((s) => s.id));
    const traits = data.traits
      .filter((t) => !findDiagnosis(`${t.label} ${t.behavior} ${t.evidence}`))
      .map(({ signal: id, ...t }): Trait => ({
        id: newId('t'),
        category: t.category,
        label: clip(t.label, 60),
        behavior: clip(t.behavior, 240),
        evidence: clip(t.evidence, 240),
        ...(known.has(id) ? { signal: id } : {}),
      }));
    return mergeProfile(request.previous, {
      headline: clip(data.headline, 120),
      speechGuide: clip(data.speechGuide, 400),
      catchphrases: [...new Set(data.catchphrases.map((c) => clip(c, 60)).filter(Boolean))].slice(0, 6),
      obsession: clip(data.obsession, 200),
      relationship: clip(data.relationship, 240),
      rivalry: clip(data.rivalry, 240),
      traits,
      locks: [],
      dropped: [],
      provenance,
    });
  }
}

function reviewDraft(draft: ProfileDraft, raw: readonly string[]): string | null {
  const text = [draft.headline, draft.speechGuide, draft.obsession, draft.relationship, draft.rivalry, ...draft.traits.flatMap((t) => [t.label, t.behavior, t.evidence])];
  const diagnosis = findDiagnosis(text.join('\n'));
  if (diagnosis) return `‘${diagnosis}’처럼 심리나 병을 진단하는 말은 쓸 수 없다.`;
  const copied = text.find((t) => quotesFrom(t, raw, 16));
  if (copied) return `대화 문장을 그대로 옮긴 칸이 있다. 바꿔 써라: “${clip(copied, 60)}”`;
  return null;
}

const same = (a: Trait, b: Trait) => (a.signal && a.signal === b.signal) || similarity(a.label, b.label) >= SAME_TRAIT;

/** 사용자가 고친 항목은 남기고, 이어지는 특징은 같은 id 를 물려준다 */
export function mergeProfile(previous: PersonaProfile | undefined, next: PersonaProfile): PersonaProfile {
  if (!previous) return next;
  const locked = (key: string) => previous.locks.includes(key);
  const keep = <K extends 'headline' | 'speechGuide' | 'catchphrases' | 'obsession' | 'relationship' | 'rivalry'>(key: K) => (locked(key) ? previous[key] : next[key]);
  const pinned = previous.traits.filter((t) => locked(`trait:${t.id}`));
  const free = previous.traits.filter((t) => !pinned.includes(t));
  const fresh = next.traits
    .filter((t) => !pinned.some((p) => same(p, t)))
    .filter((t) => !previous.dropped.some((d) => similarity(d, t.label) >= SAME_TRAIT))
    .map((t) => {
      const index = free.findIndex((p) => same(p, t));
      return index < 0 ? t : { ...t, id: free.splice(index, 1)[0]!.id };
    });
  return {
    headline: keep('headline'),
    speechGuide: keep('speechGuide'),
    catchphrases: keep('catchphrases'),
    obsession: keep('obsession'),
    relationship: keep('relationship'),
    rivalry: keep('rivalry'),
    traits: [...pinned, ...fresh].slice(0, MAX_TRAITS),
    locks: previous.locks,
    dropped: previous.dropped,
    provenance: next.provenance,
  };
}

/* ---------- 사용자가 고치기 ---------- */

type EditableField = 'headline' | 'speechGuide' | 'obsession' | 'relationship' | 'rivalry';
const lock = (profile: PersonaProfile, key: string) => (profile.locks.includes(key) ? profile.locks : [...profile.locks, key]);

export function editField(profile: PersonaProfile, field: EditableField, value: string): PersonaProfile {
  const limit = { headline: 120, speechGuide: 400, obsession: 200, relationship: 240, rivalry: 240 }[field];
  return { ...profile, [field]: value.trim().slice(0, limit), locks: lock(profile, field) };
}

export function editCatchphrases(profile: PersonaProfile, values: readonly string[]): PersonaProfile {
  const catchphrases = [...new Set(values.map((v) => v.trim().slice(0, 60)).filter(Boolean))].slice(0, 6);
  return { ...profile, catchphrases, locks: lock(profile, 'catchphrases') };
}

export function editTrait(profile: PersonaProfile, id: string, patch: Partial<Pick<Trait, 'label' | 'behavior'>>): PersonaProfile {
  const traits = profile.traits.map((t) =>
    t.id === id ? { ...t, label: (patch.label ?? t.label).trim().slice(0, 60), behavior: (patch.behavior ?? t.behavior).trim().slice(0, 240) } : t,
  );
  return { ...profile, traits, locks: lock(profile, `trait:${id}`) };
}

export function addTrait(profile: PersonaProfile, trait: Pick<Trait, 'category' | 'label' | 'behavior'>): PersonaProfile {
  if (profile.traits.length >= MAX_TRAITS) return profile;
  const id = newId('t');
  const added: Trait = { id, category: trait.category, label: trait.label.trim().slice(0, 60), behavior: trait.behavior.trim().slice(0, 240), evidence: '사용자가 직접 적음' };
  return { ...profile, traits: [...profile.traits, added], locks: lock(profile, `trait:${id}`) };
}

export function dropTrait(profile: PersonaProfile, id: string): PersonaProfile {
  const gone = profile.traits.find((t) => t.id === id);
  if (!gone) return profile;
  return {
    ...profile,
    traits: profile.traits.filter((t) => t.id !== id),
    locks: profile.locks.filter((l) => l !== `trait:${id}`),
    dropped: [...profile.dropped, gone.label].slice(-20),
  };
}

/* ---------- AI 한 명 ---------- */

export function createPersona(input: { name: string; intro: string }): Persona {
  const now = new Date().toISOString();
  return {
    id: newId('p'),
    name: input.name.trim().slice(0, LIMITS.name),
    intro: input.intro.trim().slice(0, LIMITS.intro),
    origin: 'mine',
    createdAt: now,
    updatedAt: now,
    messages: [],
    materials: [],
    directives: [],
    pastSignatures: [],
  };
}

/** 예시나 공유받은 카드를 선수로 등록한다. 대화가 없으므로 훈련은 할 수 없다. */
export function fromCard({ id, name, intro, profile, signature }: FighterCard, origin: 'sample' | 'guest'): Persona {
  return { ...createPersona({ name, intro }), id, origin, profile, signature };
}

/** 붙여 넣은 자료가 먼저, 훈련실 대화가 나중 */
export const personaLines = (persona: Persona): ChatLine[] => [
  ...persona.materials.flatMap((m) => m.lines),
  ...persona.messages.map(({ role, text, reaction }) => ({ role, text, ...(reaction ? { reaction } : {}) })),
];

/** 지참물이 지금 프로필에 있는 특징에서 나온 것인지 */
export const signatureFits = (persona: Persona): boolean => persona.profile?.traits.some((t) => t.id === persona.signature?.anchorTraitId) ?? false;

type SignatureText = 'name' | 'kind' | 'description' | 'appearance' | 'usage' | 'reason' | 'distinction' | 'tagline';
export const SIGNATURE_LIMITS: Record<SignatureText, number> = { name: 80, kind: 60, description: 400, appearance: 300, usage: 300, reason: 400, distinction: 300, tagline: 100 };

export function editSignature(signature: Signature, field: SignatureText, value: string): Signature {
  const text = value.trim().slice(0, SIGNATURE_LIMITS[field]);
  return text && text !== signature[field] ? { ...signature, [field]: text, edited: true } : signature;
}

/** 대결과 공유에 쓰는 공개 정보. 대화와 편집 흔적은 빼고 넘긴다. */
export function toCard(persona: Persona): FighterCard | null {
  const { profile, signature } = persona;
  if (!profile?.traits.length || !signature) return null;
  return { id: persona.id, name: persona.name, intro: persona.intro, profile: { ...profile, locks: [], dropped: [] }, signature };
}
