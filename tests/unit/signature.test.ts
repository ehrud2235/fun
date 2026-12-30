import { describe, expect, it } from 'vitest';
import { HABITS } from '../../src/core/mock/habits';
import { FORMS, ITEMS } from '../../src/core/mock/items';
import { MockProvider } from '../../src/core/mock/MockProvider';
import { ModelGateway } from '../../src/core/ModelGateway';
import { SAMPLES } from '../../src/core/samples';
import { alike, findCliche, SignatureGenerator, type ManifestDraft, type SignatureDraft } from '../../src/core/SignatureGenerator';
import { TOPICS } from '../../src/core/topics';
import { FighterCardSchema, type BattleRequest, type SignatureRequest } from '../../src/core/types';
import { ScriptedProvider } from '../helpers';

const profile = SAMPLES[0]!.profile;
const request: SignatureRequest = { name: '가', profile, topics: ['답장', '퇴근'], avoid: [] };
const draft = (patch: Partial<SignatureDraft> = {}): SignatureDraft => ({
  rejected: [{ name: '사직서', why: '누구나 품고 있음' }],
  anchor: 't2',
  name: '되돌려 보낸 결재판 3개',
  kind: '사무용품',
  description: '설명',
  appearance: '외형',
  usage: '사용법',
  reason: '이유',
  distinction: '차이',
  tagline: '한 줄',
  ...patch,
});
const form = (name: string): ManifestDraft => ({ name, kind: '도구', description: '설명', usage: '사용', link: '연결', surprise: '놀람', entrance: '등장' });
const generator = (...replies: unknown[]) => {
  const provider = new ScriptedProvider(...replies);
  return { provider, signatures: new SignatureGenerator(new ModelGateway(provider)) };
};
const battle = (patch: Partial<BattleRequest> = {}): BattleRequest => ({ id: 'b1', mode: 'wild', topic: '비가 오는데 우산이 하나뿐이다', a: SAMPLES[0]!, b: SAMPLES[1]!, avoid: { a: [], b: [] }, ...patch });

describe('SignatureGenerator', () => {
  it('[T-SIG-01] 여덟 칸과 반려한 물건, 출처를 모두 채운다', async () => {
    const { signatures } = generator(draft());
    const made = await signatures.create(request);
    for (const field of ['name', 'kind', 'description', 'appearance', 'usage', 'reason', 'distinction', 'tagline'] as const) expect(made[field]).not.toBe('');
    expect(made.rejected).toEqual([{ name: '사직서', why: '누구나 품고 있음' }]);
    expect(made.anchorTraitId).toBe('t2');
    expect(made.provenance).toMatchObject({ mode: 'live', attempts: 1 });
  });

  it('[T-SIG-02] 고를 물건을 정해 주지 않고, 물건이 아닌 것도 허용한다고 알린다', async () => {
    const { provider, signatures } = generator(draft());
    await signatures.create(request);
    await signatures.create({ ...request, name: '나' });
    const [first, second] = provider.requests;
    expect(first!.system).toMatch(/일상 물건.*기괴한 물건.*개념.*기술.*말버릇.*비유.*행동.*전략.*낙서.*해결 방법/s);
    // 예시를 보여 주면 모두 그 근처를 맴돈다
    for (const s of SAMPLES) expect(first!.system).not.toContain(s.signature.name);
    // 찾아볼 방향은 AI 마다 다르다
    expect(first!.messages[0]!.content.split('</자료>')[1]).not.toBe(second!.messages[0]!.content.split('</자료>')[1]);
  });

  it('[T-SIG-03] 프로필에 없는 특징을 근거로 대면 돌려보내고, 끝내 틀리면 첫 특징에 묶는다', async () => {
    const { provider, signatures } = generator(draft({ anchor: '없는것' }));
    const made = await signatures.create(request);
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]!.messages.at(-1)!.content).toContain('t1, t2, t3, t4');
    expect(made.anchorTraitId).toBe('t1');
  });

  it('[T-SIG-04] 대결마다 버릇은 그대로 두고 모습은 새로 만들게 한다', async () => {
    const { provider, signatures } = generator(form('‘넵’ 온도별 견본첩'), form('우산 양보 대장'));
    const [a] = SAMPLES;
    const made = await signatures.manifest({ fighter: a!, opponent: { name: '나', headline: '', item: '' }, mode: 'wild', topic: '비가 오는데 우산이 하나뿐이다', avoid: ['지난번 우산꽂이'] });
    const asked = provider.requests[0]!.messages[0]!.content;
    expect(asked).toContain(`오늘도 지켜야 할 버릇: ${a!.profile.traits[0]!.label}`);
    expect(asked).toContain('지난번 우산꽂이');
    // 대표 지참물을 그대로 들고 나오면 다시 만든다
    expect(provider.requests).toHaveLength(2);
    expect(made.name).toBe('우산 양보 대장');
  });

  it('[T-SIG-05] 양쪽이 비슷한 것을 들고 나오면 한쪽을 다시 만든다', async () => {
    const answers: Record<string, string[]> = { [SAMPLES[0]!.name]: ['접었다 편 우산 비닐'], [SAMPLES[1]!.name]: ['두 번 접은 우산 비닐', '빗물 끓이는 냄비'] };
    const { provider, signatures } = generator((r: { messages: { content: string }[] }) => form(answers[r.messages[0]!.content.match(/선수 이름: (.+)/)![1]!]!.shift()!));
    const made = await signatures.pair(battle());
    expect(made.regenerated).toBe('b');
    expect(made.b.name).toBe('빗물 끓이는 냄비');
    expect(provider.requests[2]!.messages[0]!.content).toContain('접었다 편 우산 비닐');
  });

  it('[T-SIG-06] 흔한 무기와 닳은 상징, 꾸밈말로 만든 이름을 돌려보낸다', () => {
    for (const bad of ['검', '진실의 검', '거대한 방패', '논리의 저울', '황금 돋보기', '끝없는 메아리', '마음의 나침반', '레이저 총']) expect(findCliche(bad), bad).not.toBeNull();
    for (const good of ['결재 도장 검사 대장', '3번 창구 번호표', '접힌 우산 7년치', '총무과에서 빌린 의자', '총 41번 쓴 물티슈', '반찬통 뚜껑', '활짝 웃다가 멈춘 입꼬리']) expect(findCliche(good), good).toBeNull();
  });

  it('[T-SIG-07] 예전 지참물이나 예시 선수의 것과 겹치면 사유를 붙여 다시 묻는다', async () => {
    const { provider, signatures } = generator(draft({ name: '접힌 결재판 셋' }), draft({ name: '‘넵’ 온도별 견본집' }));
    const made = await signatures.create({ ...request, avoid: ['접힌 결재판 셋'] });
    expect(provider.requests).toHaveLength(2);
    expect(provider.requests[1]!.messages.at(-1)!.content).toContain('이미 접수된');
    expect(made.provenance.attempts).toBe(2);
    expect(alike('저녁 할인 스티커 묶음', '4-3번 문 앞 발자국 스티커')).toBe(false);
    expect(alike('노란 우산', '찢어진 우산')).toBe(true);
  });

  it('[T-SIG-08] 예시 선수 다섯도 같은 접수 기준을 지키고 서로 겹치지 않는다', () => {
    const names = SAMPLES.map((s) => s.signature.name);
    for (const s of SAMPLES) {
      expect(FighterCardSchema.safeParse(s).success, s.name).toBe(true);
      expect(findCliche(s.signature.name), s.name).toBeNull();
      expect(s.profile.traits.map((t) => t.id)).toContain(s.signature.anchorTraitId);
      expect(s.profile.provenance.mode).toBe('handmade');
    }
    names.forEach((a, i) => names.slice(i + 1).forEach((b) => expect(alike(a, b), `${a} / ${b}`).toBe(false)));
  });

  it('[T-SIG-09] Mock 문장집의 지참물도 같은 기준을 지키고, 빈칸이 남지 않는다', async () => {
    const signatures = new SignatureGenerator(new ModelGateway(new MockProvider()));
    for (const habit of HABITS) {
      expect(ITEMS[habit.id].length).toBeGreaterThan(1);
      expect(FORMS[habit.id].length).toBeGreaterThan(1);
      const own = { ...profile, traits: [{ ...profile.traits[0]!, label: habit.label }] };
      const made = await signatures.create({ ...request, profile: own });
      const again = await signatures.create({ ...request, profile: own, avoid: [made.name] });
      expect(again.name).not.toBe(made.name);
      // 문장집을 다 써도 방금 것을 또 내놓지는 않는다
      const third = await signatures.create({ ...request, profile: own, avoid: [made.name, again.name] });
      expect(third.name).not.toBe(again.name);
      for (const topic of [...TOPICS.verbal, ...TOPICS.wild]) {
        const shown = await signatures.manifest({ fighter: { ...SAMPLES[0]!, id: 'x', profile: own, signature: { ...made, anchorTraitId: 't1' } }, opponent: { name: '나', headline: '', item: '' }, mode: 'verbal', topic: topic.text, avoid: [] });
        expect(JSON.stringify([made, shown]), `${habit.id} ${topic.text}`).not.toMatch(/\{\w|undefined/);
        expect(findCliche(shown.name), shown.name).toBeNull();
        expect(shown.provenance).toMatchObject({ mode: 'mock', attempts: 1 });
      }
    }
  });
});
