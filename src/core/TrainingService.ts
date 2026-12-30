import { z } from 'zod';
import type { ModelGateway } from './ModelGateway';
import { trainingMessages, trainingSystem } from './prompts';
import { maskPrivate } from './safety';
import { LIMITS, type ChatLine, type Provenance, type ReplyRequest } from './types';

const ReplyDraft = z.object({ text: z.string().min(1) });

export interface Reply {
  text: string;
  provenance: Provenance;
}

/** 훈련실 대화를 맡는다. 저장은 하지 않는다. */
export class TrainingService {
  private readonly gateway: ModelGateway;

  constructor(gateway: ModelGateway) {
    this.gateway = gateway;
  }

  async reply(request: ReplyRequest, signal?: AbortSignal): Promise<Reply> {
    const { data, provenance } = await this.gateway.run({
      task: 'training.reply',
      system: trainingSystem(request),
      messages: trainingMessages(request.lines),
      schema: ReplyDraft,
      effort: 'low',
      context: request,
      ...(signal ? { signal } : {}),
    });
    return { text: data.text.trim().slice(0, LIMITS.message * 2), provenance };
  }
}

/* ---------- 붙여 넣은 대화 ---------- */

export interface PastedTalk {
  /** 나온 순서대로 적은 말한 사람들. 이름표가 없는 글이면 비어 있다. */
  speakers: string[];
  /** AI 로 보이는 사람 */
  aiSpeaker: string | null;
  turns: { speaker: string; text: string }[];
}

const USER_NAMES = /^(나|저|사용자|유저|user|me|you|human|나의 말|내 말)$/i;
const AI_NAMES = /^(ai|assistant|chat ?gpt|gpt[\w.-]*|claude|gemini|copilot|bot|봇|챗봇|인공지능|클로드|제미나이|챗지피티|뤼튼|.*(gpt|claude|gemini|클로드)의 말)$/i;

/** 카카오톡 내보내기: [이름] [오후 3:12] 내용 */
const KAKAO = /^\[([^\]]{1,20})\]\s*\[[^\]]{1,12}\]\s*(.*)$/;
/** 이름: 내용. ChatGPT 화면을 복사하면 ‘나의 말:’ 처럼 이름만 한 줄로 온다. */
const LABEL = /^([^\s:：][^:：\n]{0,19})\s*[:：]\s*(.*)$/;
/** 카카오톡이 날짜마다 넣는 줄 */
const DATE_RULE = /^-{3,}.*-{3,}$/;

/**
 * 복사해 온 대화를 말한 사람별로 나눈다. 연락처와 번호는 가린다.
 * 이름표가 없으면 빈 줄로 나눈 덩어리를 사용자, AI 차례로 본다.
 */
export function parseTalk(raw: string): PastedTalk {
  const text = maskPrivate(raw.slice(0, LIMITS.material)).replace(/\r/g, '');
  const rows = text.split('\n').filter((line) => !DATE_RULE.test(line.trim()));
  const turns: PastedTalk['turns'] = [];
  const labels = new Map<string, number>();
  for (const line of rows) {
    const label = (line.match(KAKAO) ?? line.match(LABEL))?.[1]?.trim();
    if (label) labels.set(label, (labels.get(label) ?? 0) + 1);
  }
  // 두 번 이상 나오거나 이름으로 알아볼 수 있는 것만 말한 사람으로 본다. ‘주의: …’ 같은 줄을 거른다.
  const known = new Set([...labels].filter(([l, n]) => n >= 2 || USER_NAMES.test(l) || AI_NAMES.test(l)).map(([l]) => l));

  if (known.size >= 2) {
    for (const line of rows) {
      const found = line.match(KAKAO) ?? line.match(LABEL);
      const speaker = found?.[1]?.trim();
      const last = turns.at(-1);
      if (speaker && known.has(speaker)) {
        if (last?.speaker === speaker) last.text += `\n${found![2]}`;
        else turns.push({ speaker, text: found![2]! });
      } else if (last) last.text += `\n${line}`;
    }
  } else {
    text.split(/\n\s*\n/).forEach((block, i) => turns.push({ speaker: i % 2 ? 'AI' : '나', text: block }));
  }

  const clean = turns.map((t) => ({ speaker: t.speaker, text: t.text.trim() })).filter((t) => t.text);
  const speakers = [...new Set(clean.map((t) => t.speaker))];
  const user = speakers.find((s) => USER_NAMES.test(s));
  const aiSpeaker = speakers.find((s) => AI_NAMES.test(s)) ?? speakers.find((s) => s !== (user ?? speakers[0])) ?? null;
  return { speakers, aiSpeaker, turns: clean };
}

/** 누가 AI 인지 정해지면 대화 줄로 바꾼다. AI 가 아닌 사람은 모두 사용자로 본다. */
export function toLines(talk: PastedTalk, aiSpeaker: string): ChatLine[] {
  return talk.turns.map((t) => ({ role: t.speaker === aiSpeaker ? 'ai' : 'user', text: t.text.slice(0, LIMITS.message * 2) }));
}
