import { describe, expect, it } from 'vitest';
import { CoreEngine } from '../../src/core/engine';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ModelGateway } from '../../src/core/ModelGateway';
import {
  addTrait,
  createPersona,
  dropTrait,
  editCatchphrases,
  editField,
  editTrait,
  mergeProfile,
  personaLines,
  PersonaService,
  type ProfileDraft,
} from '../../src/core/PersonaService';
import { similarity } from '../../src/core/text';
import { TRAIT_CATEGORIES, type ChatLine, type ProfileRequest } from '../../src/core/types';
import { ScriptedProvider } from '../helpers';

const lines: ChatLine[] = [
  { role: 'user', text: '팀장이 넵 말고 네라고 답했는데 이거 화난 거야?' },
  { role: 'ai', text: '죄송합니다만 7퍼센트 정도 화나신 것 같습니다.' },
  { role: 'user', text: '그럼 나도 네라고 할까' },
  { role: 'ai', text: '죄송합니다만 그건 전쟁입니다. 11분 뒤에 넵을 보내십시오.', reaction: 'like' },
  { role: 'user', text: '넵 뒤에 느낌표는?' },
  { role: 'ai', text: '죄송합니다만 2개부터는 비굴합니다.' },
  { role: 'user', text: '퇴근하고 싶다' },
  { role: 'ai', text: '죄송합니다만 18시 3분이 가장 자연스럽습니다.' },
];
const request: ProfileRequest = { name: '조과장봇', intro: '', lines, directives: ['존댓말은 유지해'] };

const draft = (extra: Partial<ProfileDraft> = {}): ProfileDraft => ({
  headline: '답장 한 글자의 온도를 재는 AI',
  speechGuide: '‘죄송합니다만’으로 시작해 숫자로 끝낸다.',
  catchphrases: ['죄송합니다만', '죄송합니다만', '넵'],
  obsession: '느낌표의 개수',
  relationship: '상사의 짧은 답장을 해석해 달라는 사람의 AI',
  rivalry: '반박당하면 더 깊이 사과한다.',
  traits: [
    { category: 'attitude', label: '사과부터 하고 센 말을 한다', behavior: '답을 하기 전에 먼저 죄송하다고 한다.', evidence: '문장 5개 가운데 4번 사과로 시작했다.', signal: 'apology' },
    { category: 'solving', label: '답장 시각을 분 단위로 정해 준다', behavior: '언제 보낼지 분까지 말한다.', evidence: '답장 시각을 두 번 정해 주었다.', signal: '없는신호' },
  ],
  ...extra,
});

describe('PersonaService', () => {
  it('[T-PER-01] 이름과 소개만으로 AI 를 만들고, 성격 유형은 어디에도 없다', () => {
    const p = createPersona({ name: '  조과장봇  ', intro: '답장 상담' });
    expect(p).toMatchObject({ name: '조과장봇', intro: '답장 상담', origin: 'mine', messages: [], directives: [] });
    expect(p.id).toMatch(/^p[a-z0-9]{10}$/);
    expect(Object.keys(p).join()).not.toMatch(/type|class|preset|성격/i);
    expect(p.profile).toBeUndefined();
  });

  it('[T-PER-02] 집계표, 지시, 반응을 근거로 넘기고 특징마다 근거를 받는다', async () => {
    const provider = new ScriptedProvider(draft());
    const profile = await new PersonaService(new ModelGateway(provider)).profile(request);
    const sent = provider.requests[0]!.messages[0]!.content;
    expect(sent).toContain('사과부터 한다: 문장 5개 중 4번 (signal: apology)');
    expect(sent).toContain('존댓말은 유지해');
    expect(sent).toContain('AI (사용자가 좋아함): 죄송합니다만 그건 전쟁입니다.');
    for (const label of Object.values(TRAIT_CATEGORIES)) expect(provider.requests[0]!.system).toContain(label);

    expect(profile.catchphrases).toEqual(['죄송합니다만', '넵']);
    expect(profile.traits[0]).toMatchObject({ signal: 'apology', evidence: '문장 5개 가운데 4번 사과로 시작했다.' });
    expect(profile.traits[1]).not.toHaveProperty('signal');
    expect(profile.traits.every((t) => t.evidence)).toBe(true);
    expect(profile.provenance.mode).toBe('live');
  });

  it('[T-PER-03] 대화를 그대로 옮기거나 진단하는 말이 있으면 다시 쓰게 한다', async () => {
    const copied = draft({ relationship: '팀장이 넵 말고 네라고 답했는데 이거 화난 거냐고 묻는 사람의 AI' });
    const a = new ScriptedProvider(copied, draft());
    await new PersonaService(new ModelGateway(a)).profile(request);
    expect(a.requests[1]!.messages.at(-1)!.content).toContain('그대로 옮긴 칸');

    const diagnosing = draft({ traits: [...draft().traits, { category: 'attitude', label: 'INFJ 성향', behavior: '불안장애가 있어 보인다.', evidence: '느낌', signal: '' }] });
    const b = new ScriptedProvider(diagnosing);
    const profile = await new PersonaService(new ModelGateway(b)).profile(request);
    expect(b.requests).toHaveLength(2);
    expect(JSON.stringify(profile)).not.toMatch(/INFJ|불안장애/);
  });

  it('[T-PER-04] 사용자가 고친 항목은 다시 뽑아도 남고, 지운 특징은 되살아나지 않는다', async () => {
    const service = new PersonaService(new ModelGateway(new ScriptedProvider(draft())));
    let p = await service.profile(request);
    const [first, second] = p.traits;
    p = editField(p, 'headline', '넵의 달인');
    p = editTrait(p, second!.id, { label: '퇴근 시각을 초 단위로 정한다' });
    p = editCatchphrases(p, ['넵!', '넵!', ' ']);
    p = addTrait(p, { category: 'humor', label: '이모티콘을 정색하고 읽는다', behavior: 'ㅠㅠ 를 ‘유유’라고 읽는다.' });
    p = dropTrait(p, first!.id);

    const again = await service.profile({ ...request, previous: p });
    expect(again.headline).toBe('넵의 달인');
    expect(again.catchphrases).toEqual(['넵!']);
    expect(again.obsession).toBe('느낌표의 개수');
    expect(again.traits.map((t) => t.label)).toEqual(['퇴근 시각을 초 단위로 정한다', '이모티콘을 정색하고 읽는다', '답장 시각을 분 단위로 정해 준다']);
    expect(again.dropped).toEqual(['사과부터 하고 센 말을 한다']);
  });

  it('[T-PER-05] 이어지는 특징은 id 를 물려받아 지참물과의 연결이 끊기지 않는다', async () => {
    const service = new PersonaService(new ModelGateway(new ScriptedProvider(draft())));
    const before = await service.profile(request);
    const after = await service.profile({ ...request, previous: before });
    expect(after.traits.map((t) => t.id)).toEqual(before.traits.map((t) => t.id));
    expect(mergeProfile(undefined, before)).toBe(before);
  });

  it('[T-PER-06] 서로 다른 대화로 만든 두 AI 는 프로필이 다르다 (Mock)', async () => {
    const engine = new CoreEngine(new MockProvider());
    const make = async (name: string, asks: string[], directives: string[]) => {
      const talk: ChatLine[] = [];
      for (const text of asks) {
        talk.push({ role: 'user', text });
        talk.push({ role: 'ai', text: (await engine.reply({ name, intro: '', lines: talk, directives })).text });
      }
      return engine.profile({ name, intro: '', lines: talk, directives });
    };
    const a = await make('가', ['라면 물은?', '라면에 계란은?', '라면 또 먹어도 돼?', '라면 말고 뭐 먹지'], ['숫자로 말해']);
    const b = await make('나', ['근데 회의가 또 있어', '아니 회의록은 누가 써', '근데 회의실은 왜 추워', '아니 회의가 안 끝나'], ['반말로 해']);
    expect(similarity(a.headline, b.headline)).toBeLessThan(0.3);
    expect(a.traits[0]!.label).not.toBe(b.traits[0]!.label);
    expect(a.speechGuide).not.toBe(b.speechGuide);
    expect(b.speechGuide).toContain('반말');
    expect(a.provenance.mode).toBe('mock');
  });

  it('[T-PER-07] 승인한 자료와 훈련실 대화만 재료가 된다', () => {
    const p = createPersona({ name: '가', intro: '' });
    p.messages.push({ id: 'm1', at: '', role: 'user', text: '안녕' });
    p.materials.push({ id: 'x', title: '예전 대화', approvedAt: '2026-01-01', lines: [{ role: 'ai', text: '반갑습니다' }] });
    expect(personaLines(p)).toEqual([
      { role: 'ai', text: '반갑습니다' },
      { role: 'user', text: '안녕' },
    ]);
  });
});
