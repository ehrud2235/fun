import { describe, expect, it } from 'vitest';
import { clip, josa, keyword, quotesFrom, sentences, similarity, speechLevel, toLevel, topicWords } from '../../src/core/text';

describe('한글 문장 도구', () => {
  it('[T-TXT-01] 받침에 맞춰 조사를 붙인다', () => {
    expect([josa('라면', '은/는'), josa('회의', '은/는'), josa('‘근데’', '으로/로'), josa('물', '으로/로'), josa('11칸', '이나/나'), josa('3', '을/를')]).toEqual([
      '라면은',
      '회의는',
      '‘근데’로',
      '물로',
      '11칸이나',
      '3을',
    ]);
  });

  it('[T-TXT-02] 문장 끝을 보고 말투를 가린다', () => {
    expect(['밥은 먹었어?', '그건 좀 비싸네요 ㅎㅎ', '확인했습니다.', '결론은 반대임', '라면!'].map(speechLevel)).toEqual(['banmal', 'yo', 'nida', 'eum', null]);
  });

  it('[T-TXT-03] Mock 문장을 해요체와 반말로 바꾼다', () => {
    const cases: [string, string, string][] = [
      ['저는 반대입니다.', '저는 반대예요.', '나는 반대야.'],
      ['그건 제 잘못이 아닙니다.', '그건 제 잘못이 아니에요.', '그건 내 잘못이 아니야.'],
      ['반값에 드리겠습니다.', '반값에 드릴게요.', '반값에 줄게.'],
      ['뭐 하실 겁니까?', '뭐 하실 거예요?', '뭐 할 거야?'],
      ['추천합니다.', '추천해요.', '추천해.'],
      ['둘은 다릅니다.', '둘은 달라요.', '둘은 달라.'],
      ['밥부터 드십시오.', '밥부터 드세요.', '밥부터 먹어.'],
      ['알겠습니다.', '알겠어요.', '알겠어.'],
      ['시간이 줄어듭니다.', '시간이 줄어들어요.', '시간이 줄어들어.'],
      ['중요한 건 압니다.', '중요한 건 알아요.', '중요한 건 알아.'],
      ['편해 보입니다.', '편해 보여요.', '편해 보여.'],
      ['어디 계십니까?', '어디 계세요?', '어디 있어?'],
      ['왼쪽입니까, 오른쪽입니까?', '왼쪽이에요, 오른쪽이에요?', '왼쪽이야, 오른쪽이야?'],
      ['동의합니다(단, 오늘은 뺍니다).', '동의해요(단, 오늘은 빼요).', '동의해(단, 오늘은 빼).'],
      ['죄송합니다만 저한테는 안 들립니다.', '죄송합니다만 저한테는 안 들려요.', '미안한데 나한테는 안 들려.'],
    ];
    for (const [nida, yo, banmal] of cases) {
      expect(toLevel(nida, 'yo')).toBe(yo);
      expect(toLevel(nida, 'banmal')).toBe(banmal);
      expect(toLevel(nida, 'nida')).toBe(nida);
    }
  });

  it('[T-TXT-04] 대화의 화제를 조사 없이 뽑는다', () => {
    const topics = topicWords(['라면 물 몇 ml가 좋아?', '라면은 역시 꼬들면이지', '오늘도 라면을 먹었어', '고양이가 라면 봉지를 밟았어', '고양이 귀여워']);
    expect(topics[0]).toEqual({ word: '라면', count: 4 });
    expect(topics[1]).toEqual({ word: '고양이', count: 2 });
    expect(topics.map((t) => t.word)).not.toContain('오늘도');
    expect(keyword('잠이 안 와')).toBe('잠');
    expect(keyword('응 그래 맞아')).toBeNull();
    const picked = ['오늘은 비가 와서 못 가겠어요', '그래서 이번엔 선인장을 샀어', '집에는 언제 가', '유튜브만 보다가 하루가 갔어', '바다가 보고 싶어', '코딩하다가 버그를 못 찾겠어', '불만 있어?', '고양이랑 놀았어', '월요일이라서 졸려'].map(keyword);
    expect(picked).toEqual(['비', '선인장', '집', '유튜브', '바다', '버그', '불만', '고양이', '월요일']);
  });

  it('[T-TXT-05] 이름이 비슷한지, 원문을 그대로 옮겼는지 잰다', () => {
    expect(similarity('녹슨 반찬통', '녹슨 반찬통!')).toBe(1);
    expect(similarity('11칸짜리 반찬통', '13칸짜리 반찬통')).toBeGreaterThan(0.6);
    expect(similarity('반찬통', '할인 스티커')).toBe(0);
    const chat = ['어제 팀장한테 넵이라고 보냈는데 답이 없어'];
    expect(quotesFrom('팀장한테 ‘넵’이라고 보냈는데 답이 없는 사람', chat)).toBe(true);
    expect(quotesFrom('상사의 답장을 오래 기다리는 사람', chat)).toBe(false);
  });

  it('[T-TXT-06] 문장을 나누고, 길면 문장 끝에서 자른다', () => {
    expect(sentences('밥은 먹었어? 나는 먹었어.\nㅋㅋ\n...')).toEqual(['밥은 먹었어?', '나는 먹었어.', 'ㅋㅋ']);
    expect(clip('첫 문장입니다. 두 번째 문장은 아주 길어서 잘립니다.', 14)).toBe('첫 문장입니다.');
    expect(clip('마침표가없는아주긴한덩어리의글', 10)).toHaveLength(10);
  });
});
