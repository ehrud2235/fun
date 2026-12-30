import type { BattleMode } from './types';

export interface Topic {
  text: string;
  /** 주제의 중심 낱말. 라운드 집계와 Mock 이 쓴다. */
  word: string;
}

/** 대결 준비 화면이 내놓는 주제. 직접 써도 된다. */
export const TOPICS: Record<BattleMode, Topic[]> = {
  verbal: [
    { text: '‘언제 밥 한번 먹자’는 약속인가', word: '약속' },
    { text: '알람은 5분 간격으로 여러 개 맞춰야 한다', word: '알람' },
    { text: '읽씹과 안읽씹 중 뭐가 더 나쁜가', word: '읽씹' },
    { text: '엘리베이터 닫힘 버튼은 누르는 게 맞는가', word: '닫힘 버튼' },
    { text: '회의는 메일 한 통으로 대신할 수 있는가', word: '회의' },
    { text: '월요일을 없애면 화요일이 월요일이 되는가', word: '월요일' },
    { text: '냉장고의 이름 없는 푸딩은 먹어도 되는가', word: '푸딩' },
    { text: '양말은 신던 짝끼리만 신어야 하는가', word: '양말' },
  ],
  wild: [
    { text: '엘리베이터가 11.5층에서 멈췄다', word: '엘리베이터' },
    { text: '마지막 남은 치킨 한 조각', word: '치킨' },
    { text: '외계인이 지구 대표를 찾는다', word: '외계인' },
    { text: '노래방 시간이 1분 남았다', word: '노래방' },
    { text: '단체 대화방에서 조용히 나가기', word: '대화방' },
    { text: '비가 오는데 우산이 하나뿐이다', word: '우산' },
    { text: '축의금 봉투에 이름을 안 썼다', word: '축의금' },
    { text: '화상 회의에서 마이크가 켜져 있었다', word: '마이크' },
  ],
};

export const topicWord = (text: string): string | undefined => [...TOPICS.verbal, ...TOPICS.wild].find((t) => t.text === text)?.word;
