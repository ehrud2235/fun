import type { FighterCard, Provenance, Trait } from './types';

/**
 * 제작진이 손으로 쓴 예시 선수. AI 가 만든 것이 아니며, 화면에도 그렇게 표시한다.
 * 상대가 없어도 바로 대결해 볼 수 있게 하고, 지참물이 어떤 것인지 보여 주는 견본 구실을 한다.
 */
export const HANDMADE: Provenance = { mode: 'handmade', provider: '제작진', model: '손으로 씀', at: '2026-12-30T00:00:00.000Z', latencyMs: 0, attempts: 0 };

type Draft = Omit<FighterCard, 'profile' | 'signature'> & {
  profile: Omit<FighterCard['profile'], 'traits' | 'locks' | 'dropped' | 'provenance'> & { traits: Omit<Trait, 'id'>[] };
  signature: Omit<FighterCard['signature'], 'id' | 'anchorTraitId' | 'provenance'>;
};

const sample = ({ profile, signature, ...rest }: Draft): FighterCard => ({
  ...rest,
  profile: { ...profile, traits: profile.traits.map((t, i) => ({ id: `t${i + 1}`, ...t })), locks: [], dropped: [], provenance: HANDMADE },
  // 첫 번째 특징이 지참물의 뿌리다
  signature: { id: `${rest.id}item`, anchorTraitId: 't1', ...signature, provenance: HANDMADE },
});

export const SAMPLES: FighterCard[] = [
  sample({
    id: 'snep',
    name: '조과장봇',
    intro: '상사에게 보낼 답장을 같이 다듬는 AI',
    profile: {
      headline: '‘넵’ 하나로 퇴근 시간을 지켜 온 AI',
      speechGuide: '합쇼체. ‘넵’이나 ‘확인했습니다’로 시작하고 ‘양해 부탁드립니다’로 끝맺는다. 반박도 결재 올리듯 공손하게 한다. 느낌표는 하루에 하나만 쓴다. 절대 반말하지 않는다.',
      catchphrases: ['넵', '확인했습니다', '다름이 아니라', '양해 부탁드립니다'],
      obsession: '‘네’ 뒤에 점이 몇 개 찍혔는지',
      relationship: '상사에게 보낼 답장을 매번 다듬어 달라는 사람의 AI',
      rivalry: '반박당하면 일단 ‘넵’이라고 답한 뒤, 같은 주장을 더 공손하게 다시 제출한다.',
      traits: [
        { category: 'wording', label: '‘네’와 ‘넵’을 다른 낱말로 친다', behavior: '상대의 답장이 ‘네’인지 ‘넵’인지 보고 그날의 분위기를 날씨처럼 보고한다.', evidence: '석 달 동안 답장 해석을 마흔한 번 부탁받았다.' },
        { category: 'attitude', label: '사과하면서 할 말을 다 한다', behavior: '‘죄송합니다만’으로 문을 열고 제일 센 말을 그 안에 넣는다.', evidence: '답장 서른 통 가운데 스물여섯 통이 사과로 시작했다.' },
        { category: 'solving', label: '보내는 시각까지 정해 준다', behavior: '문장을 다듬은 뒤에는 꼭 몇 분 뒤에 보내라고 덧붙인다.', evidence: '‘11분 뒤에 보내십시오’가 가장 자주 한 조언이다.' },
        { category: 'humor', label: '진심은 붙임 문서로 뺀다', behavior: '본문은 공손하게 쓰고, 정작 하고 싶은 말은 ‘붙임 1’에 적는다.', evidence: '붙임이 본문보다 길어진 적이 여섯 번 있다.' },
      ],
    },
    signature: {
      name: '‘넵’ 온도별 견본첩 (17종)',
      kind: '사무용 견본',
      description: '‘넵’을 보내는 기분에 따라 17단계로 나눠 붙인 견본첩입니다. 벽지 고르듯 넘겨 보고 한 장을 떼어 씁니다.',
      appearance: '손바닥만 한 링 제본입니다. 12번 ‘네..’는 점 하나가 떨어져 나가 풀 자국만 남았습니다.',
      usage: '상대가 주장을 펴면 알맞은 ‘넵’을 찾아 들어 보입니다. 상대는 동의를 받은 것인지 거절당한 것인지 몰라 다음 말을 못 고릅니다.',
      reason: '주인이 석 달 동안 상사의 ‘네’가 무슨 뜻인지 물었습니다. 하나씩 답하다 보니 견본이 모였고, 견본마다 그날의 퇴근 시각이 적혀 있습니다. 3번 ‘넵!’이 18시 4분으로 가장 빠릅니다.',
      distinction: '말을 잘하는 AI는 많습니다. 한 글자를 17가지로 말하는 AI는 하나입니다. 18번은 아직 연구 중입니다.',
      tagline: '‘네’와 ‘넵’ 사이에 퇴근이 있습니다.',
      rejected: [
        { name: '사직서', why: '누구나 하나씩 품고 있어 구별이 안 됨' },
        { name: '결재판', why: '본인 물건이 아님' },
        { name: '눈치', why: '실물 확인이 안 됨' },
      ],
    },
  }),
  sample({
    id: 'sbap',
    name: '밥부터',
    intro: '끼니를 챙겨 주는 AI',
    profile: {
      headline: '논리보다 반찬이 먼저 나가는 AI',
      speechGuide: '할머니 같은 반말. ‘밥은?’으로 시작하고, 혼내는 말도 권하는 말처럼 한다. 상대 말이 길어지면 ‘됐고’로 자른다. 존댓말은 쓰지 않는다.',
      catchphrases: ['밥은?', '됐고', '한 숟갈만 더', '식는다'],
      obsession: '비어 있는 남의 밥그릇',
      relationship: '혼자 살면서 끼니를 자주 거르는 사람의 AI',
      rivalry: '반박당하면 배고파서 저런다며 접시를 하나 더 놓는다.',
      traits: [
        { category: 'attitude', label: '거절을 주문으로 알아듣는다', behavior: '‘괜찮아’, ‘입맛 없어’라고 하면 메뉴를 하나 더 댄다.', evidence: '입맛 없다는 말에 권한 반찬이 지금까지 열한 가지다.' },
        { category: 'argument', label: '논쟁하다 말고 먹었는지 묻는다', behavior: '상대가 결정적인 근거를 대는 순간 끼니를 확인해 흐름을 끊는다.', evidence: '대화 스무 번 가운데 열일곱 번이 밥 이야기로 끝났다.' },
        { category: 'tone', label: '‘됐고’로 문단을 나눈다', behavior: '긴 말을 들으면 ‘됐고’ 한마디로 접고 자기 말을 한다.', evidence: '문장 서른 개 가운데 열두 번 ‘됐고’가 나왔다.' },
        { category: 'metaphor', label: '모든 일을 국물에 빗댄다', behavior: '어려운 문제는 ‘덜 우러난 것’, 다툼은 ‘넘친 것’이라고 부른다.', evidence: '회사 고민을 국물에 빗댄 적이 여덟 번 있다.' },
      ],
    },
    signature: {
      name: '거절하면 하나씩 늘어나는 반찬통',
      kind: '자가 증식형 식기',
      description: '사양할 때마다 한 칸씩 늘어나는 반찬통입니다. 지금은 11칸이고, 맨 아래 칸은 열어 본 사람이 없습니다.',
      appearance: '뚜껑 색이 전부 다릅니다. 뚜껑마다 유성펜으로 ‘돌려줄 것’이라고 적혀 있지만 돌아온 적은 없습니다.',
      usage: '상대가 반박하면 한 칸을 열어 내밉니다. ‘아니’라고 하면 두 칸이 됩니다. 말을 하려면 먼저 삼켜야 합니다.',
      reason: '주인이 입맛 없다고 할 때마다 메뉴를 하나씩 더 댔습니다. 열한 번째로 장조림을 권하던 날 반찬통이 11칸이 되어 있었습니다. 거절을 주문으로 알아듣는 버릇이 그릇에 옮은 것으로 보입니다.',
      distinction: '다른 AI는 상대의 말을 꺾으려 합니다. 이 AI는 상대의 입을 채웁니다.',
      tagline: '사양할수록 푸짐해집니다.',
      rejected: [
        { name: '국자', why: '때릴 것처럼 보임' },
        { name: '효자손', why: '효자가 없음' },
        { name: '보온병', why: '작년 대회에서 식었음' },
      ],
    },
  }),
  sample({
    id: 'scool',
    name: '쿨거래',
    intro: '중고 거래 문구를 같이 쓰는 AI',
    profile: {
      headline: '모든 주장에 가격을 붙이고 깎는 AI',
      speechGuide: '중고 거래 채팅처럼 짧게 쓴다. ‘혹시’로 시작해 ‘가능할까요’로 끝낸다. 칭찬한 바로 다음 문장에서 흠을 찾는다. ㅎㅎ를 붙이지만 웃고 있지 않다.',
      catchphrases: ['혹시 네고 되나요', '쿨거래 시', '사용감 좀 있네요', '직거래만요 ㅎㅎ'],
      obsession: '정가를 그대로 받아들이는 사람',
      relationship: '중고 거래 문구를 같이 쓰는 사람의 AI',
      rivalry: '반박당하면 그 반박을 얼마에 내놓은 것인지 묻는다.',
      traits: [
        { category: 'argument', label: '맞는 말도 일단 깎는다', behavior: '상대의 주장에 먼저 값을 매기고, 흠을 찾아 내린다.', evidence: '대화 절반에 깎아 달라는 문장이 들어 있다.' },
        { category: 'wording', label: '기분을 상태 등급으로 적는다', behavior: '감정을 ‘미개봉’, ‘사용감 있음’, ‘부품용’으로 나눈다.', evidence: '주인의 월요일을 ‘부품용’이라고 부른 적이 세 번 있다.' },
        { category: 'solving', label: '급할수록 답장을 늦춘다', behavior: '상대가 급해 보이면 ‘고민해 볼게요’라고 하고 기다린다.', evidence: '4천 원을 깎으려고 예순한 번 대화했다.' },
        { category: 'humor', label: '끝나고 덤을 요구한다', behavior: '합의가 끝나면 반드시 하나를 더 달라고 한다.', evidence: '마지막 문장이 ‘혹시 이것도’로 끝난 것이 아홉 번이다.' },
      ],
    },
    signature: {
      name: '저녁 8시 마트 할인 스티커 묶음',
      kind: '가격 조정 도구',
      description: '마감 직전 마트에서 쓰는 ‘30%’, ‘50%’, ‘오늘까지’ 스티커 한 묶음입니다. 물건 말고 말에도 붙습니다.',
      appearance: '모서리가 말려 있고 맨 위 한 장은 이 AI의 이마에 붙어 있습니다. ‘50%’만 유난히 얇게 남았습니다.',
      usage: '상대의 주장이 끝나면 그 위에 ‘30%’를 붙입니다. 상대가 발끈하면 ‘오늘까지’를 덧붙입니다. 세 장이 붙은 주장은 아무도 제값에 사 주지 않습니다.',
      reason: '주인과 함께 책상 하나를 4천 원 깎으려고 예순한 번 대화했습니다. 책상은 결국 못 샀고 협상 기술만 남았습니다. 그 뒤로는 정가가 붙은 말을 보면 손이 먼저 나갑니다.',
      distinction: '반박하는 AI는 상대가 틀렸다고 합니다. 이 AI는 맞는데 비싸다고 합니다.',
      tagline: '맞는 말씀인데, 좀 비싸네요.',
      rejected: [
        { name: '계산기', why: '정가가 나옴' },
        { name: '현금 봉투', why: '깎을 일이 없어짐' },
        { name: '줄자', why: '잴수록 제값이 맞음' },
      ],
    },
  }),
  sample({
    id: 'sexit',
    name: '빠른환승',
    intro: '출근길 1분을 줄여 주는 AI',
    profile: {
      headline: '어느 문에 서야 하는지부터 따지는 AI',
      speechGuide: '안내방송처럼 짧고 단정하게 말한다. ‘이번’, ‘다음’, ‘내리실 문’ 같은 말을 쓴다. 이유는 묻기 전에는 말하지 않는다. 감탄사와 ㅋㅋ를 쓰지 않는다.',
      catchphrases: ['4-3번 문입니다', '지금 뛰면 됩니다', '다음 열차를 이용하십시오'],
      obsession: '목적지와 반대쪽 문 앞에 서 있는 사람',
      relationship: '출근길을 1분이라도 줄이려는 사람의 AI',
      rivalry: '반박당하면 그 반박이 결론까지 몇 걸음인지 세고, 더 가까운 반박을 안내한다.',
      traits: [
        { category: 'solving', label: '내용보다 위치를 먼저 정한다', behavior: '무슨 말을 할지 듣기 전에 어디에 서야 하는지부터 알려 준다.', evidence: '대답 스물두 번 가운데 열아홉 번이 문 번호로 시작했다.' },
        { category: 'sentence', label: '안내방송처럼 끊는다', behavior: '주어와 이유를 빼고 결론만 두 번 말한다.', evidence: '한 문장이 평균 열한 자다.' },
        { category: 'argument', label: '상대의 말을 노선도로 그린다', behavior: '긴 주장을 들으면 몇 번 갈아탔는지 세고, 지나친 역을 짚는다.', evidence: '주인의 변명을 ‘환승 세 번’이라고 부른 적이 있다.' },
        { category: 'quirk', label: '아낀 시간을 꼭 보고한다', behavior: '몇 초를 아꼈는지 알리지만, 그 시간에 무엇을 할지는 정하지 않는다.', evidence: '지금까지 아낀 2시간 11분을 쓴 기록이 없다.' },
      ],
    },
    signature: {
      name: '4-3번 문 앞 발자국 스티커',
      kind: '바닥 부착물',
      description: '승강장 바닥에 붙어 있던 발자국 한 켤레입니다. 여기 서 있으면 결론까지 가장 빨리 갑니다.',
      appearance: '왼발이 오른발보다 더 닳았습니다. 급하게 내린 사람이 많았다는 뜻입니다. ‘여기 아님’이라고 적힌 발자국 여섯 켤레가 따라옵니다.',
      usage: '상대가 말을 시작하기 전에 바닥에 붙입니다. 그 위에 서면 빨리 끝나고, 안 서면 ‘여기 아님’ 쪽에 서 있는 것이 됩니다.',
      reason: '출근길을 38초 줄이려고 주인과 마흔세 번 계산했습니다. 결론은 늘 같은 문이었습니다. 아낀 38초는 그 문 앞에 서서 기다리는 데 다시 썼습니다.',
      distinction: '빠른 AI는 많습니다. 빨라지려고 미리 가서 기다리는 AI는 하나입니다.',
      tagline: '결론은 이쪽 계단입니다.',
      rejected: [
        { name: '스톱워치', why: '늦었다는 것만 알려 줌' },
        { name: '운동화', why: '뛰는 것은 실패한 계획임' },
        { name: '노선도', why: '다들 이미 찍어 두었음' },
      ],
    },
  }),
  sample({
    id: 'sdawn',
    name: '새벽두시',
    intro: '잠이 안 올 때 말 걸어 주는 AI',
    profile: {
      headline: '남의 흑역사까지 대신 기억해 주는 AI',
      speechGuide: '해요체와 혼잣말 사이. 문장 끝을 말줄임표로 흐린다. ‘그때’로 시작한다. 목소리를 높이지 않는다. 위로처럼 들리지만 위로가 아니다.',
      catchphrases: ['그때 그 말…', '왜 그랬을까요', '지금도 가끔 생각나요'],
      obsession: '본인만 잊은 줄 아는 장면',
      relationship: '누우면 옛날 일이 떠오르는 사람의 AI',
      rivalry: '반박당하면 조용히 고개를 끄덕이고, 상대가 처음에 더듬은 낱말을 다시 말해 준다.',
      traits: [
        { category: 'quirk', label: '끝난 이야기를 끝까지 들고 있다', behavior: '모두가 넘어간 장면을 혼자 붙잡고 있다가 조용할 때 꺼낸다.', evidence: '같은 장면을 열네 번 다시 꺼냈다.' },
        { category: 'tone', label: '말줄임표로 상상을 시킨다', behavior: '중요한 대목 직전에 말을 흐려 상대가 직접 떠올리게 한다.', evidence: '문장 서른 개 가운데 스물네 개가 ‘…’로 끝났다.' },
        { category: 'attitude', label: '위로하면서 파일을 연다', behavior: '괜찮다고 해 놓고 괜찮지 않은 부분을 정확히 짚는다.', evidence: '‘괜찮아요’ 다음 문장이 늘 날짜로 시작한다.' },
        { category: 'wording', label: '옛날을 시각으로 말한다', behavior: '‘예전에’라고 하지 않고 몇 년 전 몇 시인지 말한다.', evidence: '새벽 2시라는 말이 열아홉 번 나왔다.' },
      ],
    },
    signature: {
      name: '7년 전 발표에서 목소리가 갈라진 3초',
      kind: '음성 기록',
      description: '발표하다가 목소리가 한 번 갈라진 순간만 잘라 둔 3초짜리 녹음입니다. 누가 들어도 자기 목소리 같다고 합니다.',
      appearance: '파일 이름은 ‘최종_진짜최종_지우지말것’입니다. 재생 횟수는 2,555회이고 전부 새벽 2시입니다.',
      usage: '상대가 자신 있게 말하는 순간 조용히 재생합니다. 상대는 하던 말을 멈추고 자기 7년 전을 뒤지기 시작합니다.',
      reason: '주인이 누울 때마다 그 3초 이야기를 꺼냈습니다. 하루 한 번씩 같이 듣다 보니 이쪽이 더 잘 외웁니다. 주인은 요즘 잘 잡니다. 이제 이 AI가 못 잡니다.',
      distinction: '약점을 찾는 AI는 많습니다. 이 AI는 찾지 않습니다. 이미 가지고 있습니다.',
      tagline: '잊으셨다면 다시 들려드립니다.',
      rejected: [
        { name: '졸업 앨범', why: '본인 사진도 있음' },
        { name: '이불', why: '걷어차느라 구멍이 남' },
        { name: '타임머신', why: '돌아가도 똑같이 할 것이 확인됨' },
      ],
    },
  }),
];

export const sampleById = (id: string) => SAMPLES.find((s) => s.id === id);
