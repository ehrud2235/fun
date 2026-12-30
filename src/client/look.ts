import { hash, rng } from '../core/random';

/** AI 마다 다른 손글씨. 크기가 제각각이라 눈으로 보기에 비슷해지도록 배율을 준다. */
const HANDS = [
  { family: "'Nanum Pen Script'", scale: 1.5 },
  { family: "'Gaegu'", scale: 1.22 },
  { family: "'Hi Melody'", scale: 1.32 },
  { family: "'Gamja Flower'", scale: 1.28 },
  { family: "'Poor Story'", scale: 1.16 },
  { family: "'East Sea Dokdo'", scale: 1.62 },
] as const;

/** 예시 선수는 성격에 맞는 글씨와 얼굴을 정해 둔다 */
const FIXED_HANDS: Record<string, number> = { snep: 4, sbap: 0, scool: 3, sexit: 1, sdawn: 2 };

export const handOf = (id: string) => HANDS[FIXED_HANDS[id] ?? hash(id) % HANDS.length]!;

export function handStyle(id: string): React.CSSProperties {
  const { family, scale } = handOf(id);
  return { '--hand': family, '--hand-scale': scale } as React.CSSProperties;
}

/* ---------- 증명사진 낙서 ---------- */

const EYES = {
  dot: '<circle cx="35" cy="54" r="2.6" fill="currentColor"/><circle cx="56" cy="54" r="2.6" fill="currentColor"/>',
  wide: '<circle cx="34" cy="53" r="6"/><circle cx="57" cy="53" r="6"/><circle cx="35.5" cy="54" r="1.8" fill="currentColor"/><circle cx="55.5" cy="54" r="1.8" fill="currentColor"/>',
  line: '<path d="M29 54h11M51 54h11"/>',
  half: '<path d="M28 52h13M50 52h13M31 52a4 4 0 0 0 8 0M53 52a4 4 0 0 0 8 0"/>',
  happy: '<path d="M29 56q5-8 11 0M51 56q5-8 11 0"/>',
  one: '<circle cx="45" cy="52" r="9"/><circle cx="47" cy="53" r="3" fill="currentColor"/>',
  glasses: '<rect x="26" y="47" width="16" height="12" rx="3"/><rect x="49" y="47" width="16" height="12" rx="3"/><path d="M42 52h7"/><circle cx="35" cy="53" r="1.6" fill="currentColor"/><circle cx="56" cy="53" r="1.6" fill="currentColor"/>',
  uneven: '<circle cx="34" cy="53" r="6.5"/><circle cx="35" cy="54" r="2" fill="currentColor"/><path d="M51 54h10"/>',
} as const;
const MOUTHS = {
  flat: '<path d="M37 70h17"/>',
  smile: '<path d="M35 68q10 10 21 0"/>',
  wavy: '<path d="M34 70q4-5 8 0t8 0 8 0"/>',
  o: '<ellipse cx="45" cy="71" rx="4" ry="5"/>',
  teeth: '<path d="M34 67h23v6q-11 6-23 0zM42 67v8M49 67v8"/>',
  smirk: '<path d="M37 71q12 2 18-6"/>',
  sorry: '<path d="M36 73q9-9 19 0"/>',
} as const;
const TOPS = {
  antenna: '<path d="M45 30V16"/><circle cx="45" cy="12" r="4"/>',
  hairs: '<path d="M38 31q-3-9-8-11M45 30V17M52 31q3-9 8-11"/>',
  perm: '<path d="M24 42a9 9 0 0 1 4-15a10 10 0 0 1 17-7a10 10 0 0 1 18 7a9 9 0 0 1 4 15"/>',
  cap: '<path d="M25 37q3-17 20-17t21 17zM60 37h16"/>',
  sprout: '<path d="M45 30V18M45 20q-10 0-11-9q11 0 11 9M45 22q9-1 9-9q-9 0-9 9"/>',
  sign: '<path d="M45 30V21"/><path d="M27 7h28l8 7-8 7H27z"/>',
  parting: '<path d="M26 44q2-17 20-17t20 17M46 27q-4 9-19 11"/>',
  cloud: '<path d="M32 25a7 7 0 1 1 5-12a9 9 0 0 1 17 1a6 6 0 1 1 3 11z"/><path d="M37 30l-2 3M47 30l-2 3M56 30l-2 3"/>',
} as const;
const BODIES = {
  plain: '<path d="M19 116q2-24 26-24t27 24"/>',
  tie: '<path d="M19 116q2-24 26-24t27 24M39 92l6 7 7-7M45 99l-4 6 4 11 5-11z"/>',
  apron: '<path d="M19 116q2-24 26-24t27 24M34 94v22M57 94v22M34 103h23"/>',
  bag: '<path d="M19 116q2-24 26-24t27 24M28 97l30 19"/>',
  collar: '<path d="M19 116q2-24 26-24t27 24M36 92l-5 9 14-3 15 3-6-9"/>',
} as const;

export interface Face {
  head: string;
  eyes: string;
  mouth: string;
  top: string;
  body: string;
}

const FIXED_FACES: Record<string, { eyes: keyof typeof EYES; mouth: keyof typeof MOUTHS; top: keyof typeof TOPS; body: keyof typeof BODIES }> = {
  snep: { eyes: 'glasses', mouth: 'sorry', top: 'parting', body: 'tie' },
  sbap: { eyes: 'happy', mouth: 'smile', top: 'perm', body: 'apron' },
  scool: { eyes: 'half', mouth: 'smirk', top: 'cap', body: 'bag' },
  sexit: { eyes: 'line', mouth: 'flat', top: 'sign', body: 'collar' },
  sdawn: { eyes: 'uneven', mouth: 'wavy', top: 'cloud', body: 'plain' },
};

/** 이름표 대신 쓰는 낙서 얼굴. 같은 AI 는 늘 같은 얼굴이다. */
export function drawFace(id: string): Face {
  const r = rng(`face:${id}`);
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const reach = 1 + (r.next() - 0.5) * 0.16;
    return [45.5 + Math.cos(angle) * 24 * reach, 58 + Math.sin(angle) * 29 * reach] as const;
  });
  const at = (i: number) => points[(i + points.length) % points.length]!;
  let head = `M${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}`;
  for (let i = 0; i < points.length; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c = (k: 0 | 1) => [p1[k] + (p2[k] - p0[k]) / 6, p2[k] - (p3[k] - p1[k]) / 6] as const;
    head += `C${c(0)[0].toFixed(1)} ${c(1)[0].toFixed(1)} ${c(0)[1].toFixed(1)} ${c(1)[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const pick = <T extends object>(set: T): keyof T => r.pick(Object.keys(set) as (keyof T)[]);
  const face = FIXED_FACES[id] ?? { eyes: pick(EYES), mouth: pick(MOUTHS), top: pick(TOPS), body: pick(BODIES) };
  return { head: `${head}Z`, eyes: EYES[face.eyes], mouth: MOUTHS[face.mouth], top: TOPS[face.top], body: BODIES[face.body] };
}
