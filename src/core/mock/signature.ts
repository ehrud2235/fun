import { hash, type Rng } from '../random';
import type { ManifestDraft, SignatureDraft } from '../SignatureGenerator';
import { keyword, similarity, type SpeechLevel } from '../text';
import { topicWord } from '../topics';
import type { ManifestInput } from '../prompts';
import type { FighterCard, PersonaProfile, SignatureRequest, Trait } from '../types';
import { fill, habitById, HABITS, type Habit, type HabitId } from './habits';
import { FORMS, ITEMS } from './items';

/** 제작진 예시 선수가 Mock 으로 싸울 때 쓸 버릇 */
const SAMPLE_HABITS: Record<string, HabitId> = { snep: 'sorry', sbap: 'care', scool: 'haggle', sexit: 'measure', sdawn: 'recall' };

const habitOfTrait = (trait: Trait): Habit | undefined => HABITS.find((h) => (trait.signal ? h.signals.includes(trait.signal) : false) || h.label === trait.label);

export const habitOfCard = (card: FighterCard): Habit => {
  const preset = SAMPLE_HABITS[card.id];
  if (preset) return habitById(preset);
  const anchor = card.profile.traits.find((t) => t.id === card.signature.anchorTraitId);
  return (anchor && habitOfTrait(anchor)) ?? firstHabit(card.profile)?.habit ?? HABITS[hash(card.name) % HABITS.length]!;
};

function firstHabit(profile: PersonaProfile): { trait: Trait; habit: Habit } | null {
  for (const trait of profile.traits) {
    const habit = habitOfTrait(trait);
    if (habit) return { trait, habit };
  }
  return null;
}

/** 프로필에 적힌 말투 */
export function levelOfCard(card: FighterCard): SpeechLevel {
  const guide = card.profile.speechGuide;
  if (/섞어/.test(guide)) return habitOfCard(card).level;
  if (/합쇼체|-습니다/.test(guide)) return 'nida';
  if (/해요체/.test(guide)) return 'yo';
  if (/반말/.test(guide)) return 'banmal';
  return habitOfCard(card).level;
}

export const wordOfTopic = (topic: string) => topicWord(topic) ?? keyword(topic) ?? '이 문제';

const fillAll = <T extends object>(template: T, vars: Record<string, string>): T =>
  JSON.parse(JSON.stringify(template), (_key, value) => (typeof value === 'string' ? fill(value, vars) : value)) as T;

/** 아직 쓰지 않은 것을 고른다. 문장집을 다 썼으면 맨 나중에 적힌 것만이라도 피한다. */
const fresh = <T extends { name: string }>(options: T[], used: readonly string[]): T => {
  const apart = (from: readonly string[]) => options.find((o) => !from.some((u) => similarity(u, o.name) >= 0.5));
  return apart(used) ?? apart(used.slice(-1)) ?? options[0]!;
};

export function mockSignature(request: SignatureRequest, random: Rng): SignatureDraft {
  const { profile } = request;
  const main = firstHabit(profile) ?? { trait: profile.traits[0]!, habit: HABITS[hash(request.name) % HABITS.length]! };
  const k = request.topics[0] ?? keyword(`${profile.obsession} ${profile.headline}`) ?? '이야기';
  const others = profile.traits.flatMap((trait) => {
    const habit = habitOfTrait(trait);
    return habit && habit !== main.habit ? [{ trait, habit }] : [];
  });
  const options = [main, ...others].flatMap(({ trait, habit }) => random.shuffle(ITEMS[habit.id]).map((item) => ({ ...fillAll(item, { k }), anchor: trait.id })));
  return fresh(options, request.avoid);
}

export function mockManifest(input: ManifestInput, random: Rng): ManifestDraft {
  const t = wordOfTopic(input.topic);
  const options = random.shuffle(FORMS[habitOfCard(input.fighter).id]).map((form) => fillAll(form, { t }));
  return fresh(options, input.avoid);
}
