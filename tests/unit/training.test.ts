import { describe, expect, it } from 'vitest';
import { CoreEngine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ModelGateway } from '../../src/core/ModelGateway';
import { maskPrivate, screenInput } from '../../src/core/safety';
import { similarity, speechLevel } from '../../src/core/text';
import { parseTalk, toLines, TrainingService } from '../../src/core/TrainingService';
import type { ReplyRequest } from '../../src/core/types';
import { ScriptedProvider } from '../helpers';

const request = (extra: Partial<ReplyRequest> = {}): ReplyRequest => ({
  name: '물조절',
  intro: '라면에 진심인 AI',
  lines: [
    { role: 'user', text: '라면 끓일 건데' },
    { role: 'ai', text: '550ml입니다.', reaction: 'like' },
    { role: 'user', text: '너무 딱딱해' },
    { role: 'ai', text: '라면은 문화입니다. 길게 설명드리겠습니다.', reaction: 'dislike' },
    { role: 'user', text: '계란은?' },
  ],
  directives: ['반말로 해'],
  ...extra,
});

describe('TrainingService', () => {
  it('[T-TRN-01] 지시, 좋아요, 별로예요를 다음 답을 부르는 프롬프트에 넣는다', async () => {
    const provider = new ScriptedProvider({ text: '하나만 넣어.' });
    const reply = await new TrainingService(new ModelGateway(provider)).reply(request());
    expect(reply.text).toBe('하나만 넣어.');
    const { system, messages } = provider.requests[0]!;
    expect(system).toContain('라면에 진심인 AI');
    expect(system).toMatch(/사용자가 남긴 지시[^\n]*\n- 반말로 해/);
    expect(system).toMatch(/사용자가 좋아한 답\n- 550ml입니다\./);
    expect(system).toMatch(/사용자가 별로라고 한 답\n- 라면은 문화입니다/);
    expect(messages.map((m) => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user']);
    expect(messages.at(-1)!.content).toBe('계란은?');
  });

  it('[T-TRN-02] Mock 도 지시한 말투를 따르고, 별로라고 한 답을 되풀이하지 않는다', async () => {
    const engine = new CoreEngine(new MockProvider());
    const first = await engine.reply(request({ directives: ['숫자로 말해', '반말로 해'] }));
    expect(speechLevel(first.text)).toBe('banmal');
    const lines: ReplyRequest['lines'] = [{ role: 'user', text: '계란은?' }, { role: 'ai', text: first.text, reaction: 'dislike' }, { role: 'user', text: '계란은?' }];
    for (const name of ['가', '나', '다', '라', '마']) {
      const next = await engine.reply(request({ name, lines, directives: ['숫자로 말해', '반말로 해'] }));
      expect(similarity(next.text, first.text)).toBeLessThan(0.5);
    }
  });

  it('[T-TRN-03] 카카오톡, ChatGPT, 이름표 없는 글을 말한 사람별로 나눈다', () => {
    const kakao = parseTalk('--------------- 2026년 3월 2일 월요일 ---------------\n[민지] [오후 3:12] 자니\n[챗봇] [오후 3:13] 안 잡니다\n[민지] [오후 3:14] 왜');
    expect(kakao).toMatchObject({ speakers: ['민지', '챗봇'], aiSpeaker: '챗봇' });
    expect(toLines(kakao, '챗봇')).toEqual([
      { role: 'user', text: '자니' },
      { role: 'ai', text: '안 잡니다' },
      { role: 'user', text: '왜' },
    ]);

    const gpt = parseTalk('나의 말:\n회의록 써 줘\n\nChatGPT의 말:\n주의: 회의가 길었네요.\n요약해 드릴게요.\n\n나의 말:\n고마워');
    expect(gpt.aiSpeaker).toBe('ChatGPT의 말');
    expect(gpt.turns[1]!.text).toBe('주의: 회의가 길었네요.\n요약해 드릴게요.');

    const plain = parseTalk('뭐 먹지\n\n국밥 드세요\n\n어제도 먹었어');
    expect(toLines(plain, plain.aiSpeaker!).map((l) => l.role)).toEqual(['user', 'ai', 'user']);
  });

  it('[T-SAF-01] 붙여 넣은 글에서 연락처를 가리고, 개인을 가리키는 주제를 막는다', () => {
    expect(maskPrivate('010-1234-5678 이고 a.b@mail.com, 900101-1234567')).toBe('[전화번호] 이고 [이메일], [주민번호]');
    expect(parseTalk('나: 01012345678로 전화해\nAI: 네\n나: 응').turns[0]!.text).toBe('[전화번호]로 전화해');
    expect(screenInput('010-1234-5678 전화하기')).toContain('개인정보');
    expect(screenInput('@someone 은 바보인가')).toContain('특정 계정');
    expect(screenInput('회의는 메일로 대신할 수 있는가')).toBeNull();
  });
});
