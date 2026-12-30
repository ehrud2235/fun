import { z } from 'zod';

/** 길이 제한. 화면, 프롬프트, 공유 코드가 같은 값을 쓴다. */
export const LIMITS = {
  name: 20,
  intro: 60,
  message: 1000,
  directive: 120,
  material: 20000,
  topic: 80,
  /** 대사에 부탁하는 길이 */
  speech: 130,
  /** 자르지 않고 받아 주는 길이. 가장 웃긴 대목이 맨 뒤에 있어서, 조금 넘친 말을 자르면 그 대목이 날아간다. */
  speechMax: 170,
  action: 150,
  move: 24,
} as const;

/** 대화에서 뽑아내는 열 가지 특징 (지시서 5장) */
export const TRAIT_CATEGORIES = {
  tone: '말투',
  wording: '단어 선택',
  sentence: '문장 구조',
  phrase: '자주 쓰는 표현',
  humor: '유머',
  argument: '논쟁 방식',
  solving: '문제 해결 습관',
  attitude: '상대를 대하는 태도',
  quirk: '반복 행동',
  metaphor: '비유와 발상',
} as const;
export type TraitCategory = keyof typeof TRAIT_CATEGORIES;
export const TraitCategorySchema = z.enum(
  Object.keys(TRAIT_CATEGORIES) as [TraitCategory, ...TraitCategory[]],
);

/** 결과가 어디서 나왔는지. mock 과 실제 LLM 결과를 섞어 보지 않기 위한 표식이다. */
export const ProvenanceSchema = z.object({
  mode: z.enum(['live', 'mock', 'handmade']),
  provider: z.string(),
  model: z.string(),
  at: z.string(),
  latencyMs: z.number(),
  attempts: z.number(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  costUsd: z.number().optional(),
});
export type Provenance = z.infer<typeof ProvenanceSchema>;
export type Origin = Provenance['mode'];

/** 누가 쓴 글인지 알리는 말. 화면과 내보낸 장면에 똑같이 적는다. */
export const ORIGIN_NOTE: Record<Origin, string> = {
  live: '실제 AI가 쓴 글입니다.',
  mock: '미리 써 둔 문장을 조립한 시연입니다. AI가 쓴 글이 아닙니다.',
  handmade: '제작진이 손으로 쓴 예시입니다. AI가 쓴 글이 아닙니다.',
};

/* ---------- 훈련 ---------- */

export const ChatLineSchema = z.object({
  role: z.enum(['user', 'ai']),
  text: z.string().max(LIMITS.message * 2),
  reaction: z.enum(['like', 'dislike']).optional(),
});
export type ChatLine = z.infer<typeof ChatLineSchema>;

export interface ChatMessage extends ChatLine {
  id: string;
  at: string;
  provenance?: Provenance;
}

/** 사용자가 직접 붙여 넣고 사용을 승인한 자료 */
export interface Material {
  id: string;
  title: string;
  lines: ChatLine[];
  approvedAt: string;
}

/** "반말로 해" 처럼 사용자가 남긴 지시 */
export interface Directive {
  id: string;
  text: string;
  at: string;
}

/* ---------- 특징 집계 ---------- */

export const SignalSchema = z.object({
  id: z.string(),
  category: TraitCategorySchema,
  label: z.string(),
  count: z.number(),
  total: z.number(),
  strength: z.number(),
  word: z.string().optional(),
});
export type Signal = z.infer<typeof SignalSchema>;

export const RegisterSchema = z.enum(['banmal', 'yo', 'nida', 'eum', 'mixed']);
export type Register = z.infer<typeof RegisterSchema>;

export const FingerprintSchema = z.object({
  aiMessages: z.number(),
  userMessages: z.number(),
  aiSentences: z.number(),
  userSentences: z.number(),
  register: RegisterSchema,
  signals: z.array(SignalSchema),
  userSignals: z.array(SignalSchema),
  topics: z.array(z.object({ word: z.string(), count: z.number() })),
});
export type Fingerprint = z.infer<typeof FingerprintSchema>;

/* ---------- 프로필 ---------- */

export const TraitSchema = z.object({
  id: z.string().max(40),
  category: TraitCategorySchema,
  label: z.string().max(60),
  behavior: z.string().max(240),
  evidence: z.string().max(240),
  /** 집계에서 나온 특징이면 그 신호의 id */
  signal: z.string().max(60).optional(),
});
export type Trait = z.infer<typeof TraitSchema>;

export const PersonaProfileSchema = z.object({
  headline: z.string().max(120),
  speechGuide: z.string().max(400),
  catchphrases: z.array(z.string().max(60)).max(6),
  obsession: z.string().max(200),
  relationship: z.string().max(240),
  rivalry: z.string().max(240),
  traits: z.array(TraitSchema).max(12),
  /** 사용자가 고친 항목. 다시 뽑아도 바뀌지 않는다. 예: "headline", "trait:<id>" */
  locks: z.array(z.string().max(60)).max(40),
  /** 사용자가 지운 특징의 이름. 다시 뽑을 때 되살아나지 않게 한다. */
  dropped: z.array(z.string().max(60)).max(20),
  provenance: ProvenanceSchema,
});
export type PersonaProfile = z.infer<typeof PersonaProfileSchema>;

/* ---------- 상징물 (지참물) ---------- */

export const SignatureSchema = z.object({
  id: z.string().max(40),
  name: z.string().max(80),
  kind: z.string().max(60),
  description: z.string().max(400),
  appearance: z.string().max(300),
  usage: z.string().max(300),
  reason: z.string().max(400),
  distinction: z.string().max(300),
  tagline: z.string().max(100),
  anchorTraitId: z.string().max(40),
  /** 이 지참물로 정하기 전에 반려한 것과 사유 */
  rejected: z.array(z.object({ name: z.string().max(80), why: z.string().max(120) })).max(6),
  /** 사용자가 문구를 고쳤는지 */
  edited: z.boolean().optional(),
  provenance: ProvenanceSchema,
});
export type Signature = z.infer<typeof SignatureSchema>;

/** 대결 한 판에만 쓰는 변형. 버릇(anchor)은 그대로 두고 모습을 바꾼다. */
export const ManifestationSchema = z.object({
  name: z.string().max(80),
  kind: z.string().max(60),
  description: z.string().max(400),
  usage: z.string().max(300),
  link: z.string().max(300),
  surprise: z.string().max(300),
  entrance: z.string().max(200),
  provenance: ProvenanceSchema,
});
export type Manifestation = z.infer<typeof ManifestationSchema>;

/* ---------- 선수 ---------- */

/** 대결과 공유에 쓰는 공개 정보. 원본 대화는 들어가지 않는다. */
export const FighterCardSchema = z.object({
  id: z.string().max(40),
  name: z.string().min(1).max(LIMITS.name),
  intro: z.string().max(LIMITS.intro),
  profile: PersonaProfileSchema,
  signature: SignatureSchema,
});
export type FighterCard = z.infer<typeof FighterCardSchema>;

export interface Persona {
  id: string;
  name: string;
  intro: string;
  /** mine: 내가 키운 AI, sample: 제작진 예시, guest: 공유받은 AI */
  origin: 'mine' | 'sample' | 'guest';
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  materials: Material[];
  directives: Directive[];
  profile?: PersonaProfile;
  signature?: Signature;
  /** 다시 만들 때 피해야 할 이전 상징물 이름 */
  pastSignatures: string[];
}

/* ---------- 대결 ---------- */

export const BattleModeSchema = z.enum(['verbal', 'wild']);
export type BattleMode = z.infer<typeof BattleModeSchema>;
export const SideSchema = z.enum(['a', 'b']);
export type Side = z.infer<typeof SideSchema>;

export const TurnSchema = z.object({
  id: z.string(),
  round: z.number(),
  side: SideSchema,
  /** 상대의 말이나 행동에서 붙잡은 것. 첫 순서면 주제에서 고른 것 */
  hook: z.string(),
  /** 기술명. 이번 말이나 행동을 부르는 짧은 이름 */
  move: z.string(),
  speech: z.string(),
  action: z.string(),
  /** 승패를 선언해서 지운 문장 수 */
  struck: z.number(),
  provenance: ProvenanceSchema,
});
export type Turn = z.infer<typeof TurnSchema>;

/** 라운드마다 코드가 세는 사실. 승패 판단이 아니다. */
export const TallySideSchema = z.object({
  /** 상대가 바로 앞에 쓴 낱말을 되받은 것 */
  echoed: z.array(z.string()),
  usedItem: z.boolean(),
  chars: z.number(),
});
export const TallySchema = z.object({ round: z.number(), a: TallySideSchema, b: TallySideSchema });
export type Tally = z.infer<typeof TallySchema>;

export const CRITERIA = {
  persona: '페르소나 일관성',
  creativity: '창의성',
  response: '상대 대응',
  humor: '유머와 표현',
  surprise: '예상 밖의 발상',
  topic: '주제 적합성',
} as const;
export type Criterion = keyof typeof CRITERIA;
export const CRITERION_KEYS = Object.keys(CRITERIA) as Criterion[];

const ScoreSchema = z.object({ a: z.number(), b: z.number(), reason: z.string() });
export const VerdictSchema = z.object({
  scores: z.object({
    persona: ScoreSchema,
    creativity: ScoreSchema,
    response: ScoreSchema,
    humor: ScoreSchema,
    surprise: ScoreSchema,
    topic: ScoreSchema,
  }),
  totals: z.object({ a: z.number(), b: z.number() }),
  winner: z.enum(['a', 'b', 'draw']),
  rounds: z.array(z.object({ round: z.number(), edge: z.enum(['a', 'b', 'even']), note: z.string() })),
  comment: z.string(),
  provenance: ProvenanceSchema,
});
export type Verdict = z.infer<typeof VerdictSchema>;

export const HighlightSchema = z.object({
  kind: z.enum(['line', 'move']),
  turnId: z.string(),
  why: z.string(),
  by: z.enum(['judge', 'office']),
});
export type Highlight = z.infer<typeof HighlightSchema>;

export const BattleRequestSchema = z.object({
  id: z.string().max(40),
  mode: BattleModeSchema,
  topic: z.string().min(1).max(LIMITS.topic),
  a: FighterCardSchema,
  b: FighterCardSchema,
  avoid: z.object({
    a: z.array(z.string().max(80)).max(12),
    b: z.array(z.string().max(80)).max(12),
  }),
  /** 중간에 끊긴 대결을 이어서 할 때, 이미 끝난 부분 */
  resume: z
    .object({
      a: ManifestationSchema,
      b: ManifestationSchema,
      turns: z.array(TurnSchema).max(12),
    })
    .optional(),
});
export type BattleRequest = z.infer<typeof BattleRequestSchema>;

export type ErrorCode =
  | 'auth'
  | 'not_granted'
  | 'rate_limited'
  | 'refused'
  | 'invalid_output'
  | 'unavailable'
  | 'cancelled'
  | 'rejected';

export type BattleEvent =
  | { type: 'manifest'; side: Side; item: Manifestation; regenerated: boolean }
  | { type: 'pending'; side: Side; round: number }
  | { type: 'turn'; turn: Turn }
  | { type: 'round'; tally: Tally }
  | { type: 'judging' }
  | { type: 'verdict'; verdict: Verdict | null; reason?: string }
  | { type: 'highlights'; highlights: Highlight[] }
  | { type: 'done' }
  | { type: 'error'; code: ErrorCode; message: string };

/* ---------- 사람의 반응 ---------- */

/** 지참물과 대사에 찍는 도장 */
export const REACTIONS = { laugh: '웃김', wow: '놀람', share: '보여주고 싶음', dull: '심심함' } as const;
export type Reaction = keyof typeof REACTIONS;

/** 대결 뒤에 묻는 네 가지 (지시서 13장 User Experience) */
export const SURVEY = {
  interest: '지참물을 보고 흥미가 생겼나요?',
  understand: '이 AI들이 어떤 AI인지 알겠나요?',
  curious: '다른 AI도 보고 싶나요?',
  again: '친구에게 보여 주거나 다시 붙여 보고 싶나요?',
} as const;
export type SurveyId = keyof typeof SURVEY;
export const ANSWERS = { yes: '네', unsure: '글쎄요', no: '아니요' } as const;
export type Answer = keyof typeof ANSWERS;

/** 대결 한 판의 기록 */
export interface BattleRecord {
  id: string;
  mode: BattleMode;
  topic: string;
  a: FighterCard;
  b: FighterCard;
  avoid: BattleRequest['avoid'];
  startedAt: string;
  /** stopped: 오류나 사용자가 멈춰서 끊김. 이어서 할 수 있다. */
  status: 'running' | 'stopped' | 'done';
  problem?: { code: ErrorCode; message: string };
  items: Partial<Record<Side, Manifestation>>;
  turns: Turn[];
  tallies: Tally[];
  /** null 이면 심판 없이 끝난 대결 */
  verdict: Verdict | null;
  /** 심판이 없는 이유 */
  verdictNote?: string;
  highlights: Highlight[];
  /** 심판 판정과 따로 두는 사람의 반응 */
  vote?: Side;
  /** 열쇠는 Turn.id 또는 'item-a', 'item-b' */
  reactions: Record<string, Reaction[]>;
  survey: Partial<Record<SurveyId, Answer>>;
}

/* ---------- 요청 ---------- */

const DirectivesSchema = z.array(z.string().max(LIMITS.directive)).max(30);

export const ReplyRequestSchema = z.object({
  name: z.string().min(1).max(LIMITS.name),
  intro: z.string().max(LIMITS.intro),
  lines: z.array(ChatLineSchema).min(1).max(400),
  directives: DirectivesSchema,
  profile: PersonaProfileSchema.optional(),
});
export type ReplyRequest = z.infer<typeof ReplyRequestSchema>;

export const ProfileRequestSchema = z.object({
  name: z.string().min(1).max(LIMITS.name),
  intro: z.string().max(LIMITS.intro),
  lines: z.array(ChatLineSchema).min(1).max(1000),
  directives: DirectivesSchema,
  previous: PersonaProfileSchema.optional(),
});
export type ProfileRequest = z.infer<typeof ProfileRequestSchema>;

export const SignatureRequestSchema = z.object({
  name: z.string().min(1).max(LIMITS.name),
  profile: PersonaProfileSchema,
  topics: z.array(z.string().max(30)).max(10),
  avoid: z.array(z.string().max(80)).max(30),
});
export type SignatureRequest = z.infer<typeof SignatureRequestSchema>;

export interface EngineStatus {
  mode: 'live' | 'mock';
  provider: string;
  model: string;
}
