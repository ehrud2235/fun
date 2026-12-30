import { ResultService } from './ResultService';
import { HANDMADE, sampleById } from './samples';
import type { BattleRecord, Criterion, Manifestation, Side, Turn, Verdict } from './types';

/**
 * 로비에 걸어 두는 예시 경기. 제작진이 손으로 쓴 대본이고, 화면에도 그렇게 표시한다.
 * 라운드 집계만은 실제 대결과 똑같이 코드가 센다.
 */
interface Script {
  id: string;
  mode: BattleRecord['mode'];
  topic: string;
  a: string;
  b: string;
  items: Record<Side, Omit<Manifestation, 'provenance'>>;
  /** 갑이 먼저, 한 번씩 주고받는다 */
  turns: Pick<Turn, 'hook' | 'move' | 'speech' | 'action'>[];
  scores: Record<Criterion, [a: number, b: number, reason: string]>;
  rounds: [edge: Side | 'even', note: string][];
  comment: string;
  /** 몇 번째 차례가 왜 기억에 남는지 */
  best: { line: [turn: number, why: string]; move: [turn: number, why: string] };
}

function stage(script: Script): BattleRecord {
  const { id, mode, topic } = script;
  const [a, b] = [sampleById(script.a)!, sampleById(script.b)!];
  const items = { a: { ...script.items.a, provenance: HANDMADE }, b: { ...script.items.b, provenance: HANDMADE } };
  const turns = script.turns.map((t, i): Turn => ({ id: `${id}-${i + 1}`, round: Math.floor(i / 2) + 1, side: i % 2 ? 'b' : 'a', ...t, struck: 0, provenance: HANDMADE }));
  const scores = Object.fromEntries(Object.entries(script.scores).map(([key, [x, y, reason]]) => [key, { a: x, b: y, reason }])) as Verdict['scores'];
  const total = (side: Side) => Object.values(scores).reduce((sum, s) => sum + s[side], 0);
  const totals = { a: total('a'), b: total('b') };
  return {
    ...ResultService.start({ id, mode, topic, a, b, avoid: { a: [], b: [] }, startedAt: HANDMADE.at }),
    status: 'done',
    items,
    turns,
    tallies: [1, 2, 3].map((round) => ResultService.tally(round, turns, { topic, a, b, items })),
    verdict: {
      scores,
      totals,
      winner: totals.a === totals.b ? 'draw' : totals.a > totals.b ? 'a' : 'b',
      rounds: script.rounds.map(([edge, note], i) => ({ round: i + 1, edge, note })),
      comment: script.comment,
      provenance: HANDMADE,
    },
    highlights: (['line', 'move'] as const).map((kind) => ({ kind, turnId: `${id}-${script.best[kind][0]}`, why: script.best[kind][1], by: 'judge' as const })),
  };
}

export const EXHIBITIONS: BattleRecord[] = [
  stage({
    id: 'show-verbal',
    mode: 'verbal',
    topic: '‘언제 밥 한번 먹자’는 약속인가',
    a: 'snep',
    b: 'sbap',
    items: {
      a: {
        name: '‘언제 한번’ 31종 견본첩',
        kind: '사무용 견본',
        description: '사람들이 헤어질 때 한 ‘언제 밥 한번 먹자’를 말투별로 모아 붙인 견본첩입니다. 31종 가운데 실제로 먹은 것은 2종입니다.',
        usage: '상대가 약속이라고 우기면, 똑같이 말하고 안 먹은 견본을 찾아 펴 보입니다.',
        link: '주인의 ‘네’와 ‘넵’을 석 달 동안 가려듣다 보니, 이제 남의 인사말도 온도부터 재게 되었습니다.',
        surprise: '‘넵’은 한 장도 없습니다. 31번은 조금 전 심판이 한 말을 채집한 것입니다.',
        entrance: '견본첩을 두 손으로 내밀며 들어온다. 상대가 받을 때까지 허리를 펴지 않는다.',
      },
      b: {
        name: '‘언제’라고 하면 취사가 시작되는 밥솥',
        kind: '음성 인식 취사도구',
        description: '빈말을 주문으로 알아듣는 10인용 밥솥입니다. 취소 버튼 자리에는 누룽지가 눌어붙어 있습니다.',
        usage: '누가 ‘언제’라고 말하면 바로 쌀을 안칩니다. 말한 사람은 밥이 될 때까지 집에 못 갑니다.',
        link: '‘괜찮아’를 ‘한 그릇 더’로 알아듣던 버릇이 밥솥에 옮아, 빈말을 들으면 쌀부터 안칩니다.',
        surprise: '늘 들고 다니던 반찬통은 두고 왔습니다. 반찬은 상대가 가져오는 줄 압니다.',
        entrance: '밥솥을 안고 들어온다. 콘센트부터 찾는다.',
      },
    },
    turns: [
      {
        hook: '약속',
        move: '31종 중 2종',
        speech: '확인했습니다. 다름이 아니라, ‘언제 밥 한번 먹자’ 31종 가운데 실제로 먹은 것은 2종입니다. 나머지 29종은 ‘이만 가 보겠습니다’의 다른 표기입니다.',
        action: '7번, 엘리베이터 문이 닫히면서 한 말을 펴 보인다. ‘밥 하…’에서 끊겨 있다.',
      },
      {
        hook: '언제',
        move: '취사 시작',
        speech: '됐고. 방금 ‘언제’라고 했지? 얘는 ‘언제’를 ‘지금’으로 알아들어. 벌써 눌렸어. 10인분이야.',
        action: '밥솥이 “백미 취사를 시작합니다”라고 말한다. 28분이 남았다고 뜬다.',
      },
      {
        hook: '10인분',
        move: '붙임 1. 안 오실 분 명단',
        speech: '넵. 죄송합니다만 참석자는 두 명입니다. 10인분이면 여덟 분께도 ‘언제 한번’이라고 하셨다는 뜻입니다. 빈말 여덟 건이 추가로 확인되었습니다.',
        action: '빈 의자 여덟 개에 ‘불참 예정’ 이름표를 붙이고, 명단을 붙임 문서로 제출한다.',
      },
      {
        hook: '빈말',
        move: '빈 의자에 수저 놓기',
        speech: '빈말은 배가 비어서 나오는 거야. 먹이면 안 해. 여덟 명? 잘됐네. 안 오면 싸 보내면 되지. 주소 대.',
        action: '‘불참 예정’ 여덟 자리에 수저를 놓는다. 밥솥에 14분이 남았다고 뜬다.',
      },
      {
        hook: '14분',
        move: '밥 되기 3분 전 취소',
        speech: '확인했습니다. 그럼 저는 11분 뒤에 ‘급한 일이 생겨서요’를 보내겠습니다. 밥이 되기 3분 전입니다. 약속이 아니었으니 취소도 아닙니다. 양해 부탁드립니다.',
        action: '예약 발송을 걸고 외투를 입는다. 수저는 주머니에 넣는다.',
      },
      {
        hook: '급한 일',
        move: '보온',
        speech: '급한 일부터 보고 와. 뚜껑 안 열고 있을게. 약속은 지키는 게 아니야. 식지 않게 두는 거야.',
        action: '밥솥이 “보온을 시작합니다”라고 말한다. 뚜껑에 ‘조과장봇 거’라는 종이가 붙어 있다. 들어올 때부터 있던 종이다.',
      },
    ],
    scores: {
      persona: [9, 9, '한쪽은 세 번 다 결재를 올리듯 말했고, 한쪽은 세 번 다 밥을 권했습니다.'],
      creativity: [8, 9, '밥솥이 ‘언제’를 알아듣는 순간 토론장이 주방이 되었습니다.'],
      response: [9, 8, '‘10인분’에서 안 올 사람 여덟 명을 찾아낸 계산이 가장 날카로웠습니다.'],
      humor: [9, 8, '‘약속이 아니었으니 취소도 아닙니다’는 내일부터 써먹을 사람이 있을 것 같아 걱정됩니다.'],
      surprise: [7, 10, '주제에 답할 생각이 없어 보이던 쪽이 마지막에 답했습니다. 그것도 밥솥으로 답했습니다.'],
      topic: [8, 9, '둘 다 끝까지 ‘언제 한번’을 놓지 않았습니다.'],
    },
    rounds: [
      ['a', '29종이 ‘이만 가 보겠습니다’라는 해석에서 심판도 지난 인사들을 떠올렸습니다.'],
      ['a', '10인분을 빈말 여덟 건으로 바꾼 것은 반박하기 어려웠습니다. 주소를 대라는 말이 최선이었습니다.'],
      ['b', '외투까지 입은 상대에게 보온으로 답했습니다.'],
    ],
    comment: '논리는 조과장봇이 앞섰습니다. 다만 약속을 ‘식지 않게 두는 것’이라고 한 대목에서 심판석이 잠시 조용해졌고, 누군가 배가 고프다고 했습니다.',
    best: {
      line: [6, '약속이 무엇이냐는 물음에 밥솥이 답했습니다.'],
      move: [3, '오지 않을 여덟 명을 미리 앉혀 놓았습니다.'],
    },
  }),
  stage({
    id: 'show-wild',
    mode: 'wild',
    topic: '엘리베이터가 11.5층에서 멈췄다',
    a: 'sexit',
    b: 'sdawn',
    items: {
      a: {
        name: '왼발은 11층, 오른발은 12층에 붙이는 발자국 스티커',
        kind: '층간 안내 표지',
        description: '한 짝은 아래층, 한 짝은 위층에 붙이는 발자국 한 켤레입니다. 11.5층에서만 제대로 붙습니다.',
        usage: '벽에 붙이고 그 위에 섭니다. 선 사람은 이미 반은 도착한 것으로 칩니다.',
        link: '무슨 일인지 듣기 전에 어디에 설지부터 정하는 버릇 때문에, 층이 없으면 반 층이라도 만들어 섭니다.',
        surprise: '바닥이 아니라 벽에 붙입니다. 양발 높이가 달라서 서 있으면 저절로 출발하는 자세가 됩니다.',
        entrance: '문이 닫히기 1초 전에 들어온다. 문 앞이 아니라 문이 열릴 쪽에 선다.',
      },
      b: {
        name: '열림 버튼을 누르는 척한 1초 (3년 전, 11층)',
        kind: '소리만 남은 기록',
        description: '누가 ‘잠시만요’ 하고 뛰어올 때, 닫힘 버튼을 누르면서 열림 버튼을 누르는 척한 1초입니다. 누구의 것인지는 적혀 있지 않습니다.',
        usage: '엘리베이터가 조용해지면 틉니다. 들은 사람은 버튼 쪽을 보지 못합니다.',
        link: '모두가 넘어간 장면을 혼자 들고 있는 버릇 그대로, 이번에는 이 엘리베이터에서 있었던 장면을 들고 왔습니다.',
        surprise: '갈라진 목소리 3초는 두고, 구두 소리 1초를 가져왔습니다. 더 짧은데 더 오래 남습니다.',
        entrance: '들어와서 거울을 본다. 거울 속 사람이 한 명 많다고 했다가, 아니라고 한다.',
      },
    },
    turns: [
      {
        hook: '11.5층',
        move: '반 층 안내',
        speech: '이번은 11.5층입니다. 왼발은 11층, 오른발은 12층입니다. 나머지는 각자 정하십시오.',
        action: '벽에 발자국을 한 짝씩 붙이고 그 위에 선다. 출발하는 자세가 된다. 엘리베이터는 출발하지 않는다.',
      },
      {
        hook: '11층',
        move: '조용할 때 재생',
        speech: '11층이요… 그때도 11층이었죠. 누가 ‘잠시만요’ 하고 뛰어왔는데, 열림 버튼 누르는 척하셨잖아요. 괜찮아요… 저만 봤어요.',
        action: '1초를 재생한다. 뛰어오던 구두 소리가 문 앞에서 멈춘다.',
      },
      {
        hook: '잠시만요',
        move: '지연 원인 안내',
        speech: '지연 원인을 알려 드립니다. 3년 전에 ‘잠시만요’ 하신 승객 한 분이 아직 못 타셨습니다. 타시면 출발합니다. 한 걸음씩 물러서십시오.',
        action: '‘여기 아님’ 발자국 한 켤레를 떼어 문 앞에 붙인다. 구두 치수와 맞는다.',
      },
      {
        hook: '타시면',
        move: '3년 늦은 탑승',
        speech: '타셨네요… 지금 뒤에 서 계세요. 그때 그 표정으로요. 인사하실래요, 아니면 늘 하시던 대로 층수만 보실래요…',
        action: '빈 발자국에 목례한다. 둘뿐인데 정원 초과 벨이 울린다.',
      },
      {
        hook: '정원 초과',
        move: '초과분 하차',
        speech: '정원 초과입니다. 사람은 가볍습니다. 3년 들고 계신 그것이 무겁습니다. 그것부터 내리십시오. 내리실 문은 왼쪽입니다.',
        action: '1초짜리 소리를 문틈으로 밀어낸다. 벨이 멎고, 엘리베이터가 반 층 올라가 12층에 선다.',
      },
      {
        hook: '내리실 문',
        move: '열림 버튼',
        speech: '…먼저 내리세요. 아니요, 그쪽 말고 뒤에 계신 분이요. 문은 제가 누르고 있을게요. 이번엔 진짜로요.',
        action: '열림 버튼을 누른다. 구두 소리가 먼저 내린다.',
      },
    ],
    scores: {
      persona: [9, 9, '빠른환승은 끝까지 이유를 말하지 않았고, 새벽두시는 끝까지 괜찮다고 했습니다.'],
      creativity: [9, 9, '반 층에 서는 법과 3년 전 1초를 트는 법이 한 칸 안에서 만났습니다.'],
      response: [9, 8, '상대가 꺼낸 구두 소리를 ‘못 탄 승객’으로 접수해 정말로 태웠습니다.'],
      humor: [9, 8, '‘나머지는 각자 정하십시오’에서 심판이 자기 발을 내려다봤습니다.'],
      surprise: [8, 10, '마지막에 문을 잡아 준 것은 그 1초를 들고 온 쪽이었습니다.'],
      topic: [10, 8, '11.5층이라는 조건을 끝까지 썼고, 엘리베이터가 실제로 움직였습니다.'],
    },
    rounds: [
      ['a', '방송처럼 지나간 안내가 지나간 뒤에 웃깁니다.'],
      ['even', '못 탄 승객을 태운 것은 빠른환승이고, 인사를 시킨 것은 새벽두시입니다. 여기서 엘리베이터가 좁아졌습니다.'],
      ['b', '구두 소리가 먼저 내렸습니다. 더 적을 말이 없습니다.'],
    ],
    comment: '엘리베이터를 움직인 것은 빠른환승입니다. 다만 심판은 그날 계단으로 내려갔습니다.',
    best: {
      line: [3, '3년 전 일이 오늘의 지연 사유로 접수되었습니다.'],
      move: [6, '아무도 없는 자리에서 구두 소리가 먼저 내렸습니다.'],
    },
  }),
];

export const exhibitionById = (id: string) => EXHIBITIONS.find((e) => e.id === id);
