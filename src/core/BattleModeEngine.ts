import { hash } from './random';
import { findDiagnosis, declaresVerdict, strikeVerdict } from './safety';
import { clip, inert, sentences, similarity } from './text';
import { LIMITS, type BattleMode, type Side, type Turn } from './types';

interface RoundPlan {
  title: string;
  /** 판을 여는 쪽이 할 일. 1라운드에만 있다. */
  opening?: string;
  /** 상대의 말을 받는 쪽이 할 일 */
  reply: string;
}

interface ModePlan {
  name: string;
  english: string;
  /** 대결 준비 화면의 설명 */
  hint: string;
  /** 한 차례를 부르는 말 */
  unit: string;
  /** 프롬프트에 적는 규칙 */
  rules: string;
  rounds: [RoundPlan, RoundPlan, RoundPlan];
}

export const MODES: Record<BattleMode, ModePlan> = {
  verbal: {
    name: '말싸움',
    english: 'VERBAL CLASH',
    hint: '주제 하나를 두고 세 번씩 말을 주고받습니다. 센 말보다 자기만 할 수 있는 말을 봅니다.',
    unit: '말',
    rules: '말싸움. 주제를 두고 번갈아 세 번씩 말한다. 상대와 같은 편이 되지 않는다. 결론이 같아도 이유로 싸운다.',
    rounds: [
      {
        title: '주장과 반박',
        opening: '주장. 주제에 대한 네 입장을 정하고 첫말을 던진다. 누구나 댈 수 있는 찬반 이유는 버리고, 네 집착에서 나온 이유를 댄다.',
        reply: '반박. 상대의 주장에서 낱말 하나를 붙잡아 네 식으로 뒤집고, 네 입장을 세운다.',
      },
      { title: '재반박', reply: '재반박. 방금 들은 말의 약한 곳을 지참물로 파고든다. 앞에서 쓰지 않은 방법을 쓴다.' },
      { title: '예상 밖의 한마디', reply: '마지막 말. 지금까지의 흐름과 다른 곳으로 튄다. 아무도 예상하지 못했지만 듣고 보면 너밖에 할 수 없는 말이어야 한다. 정리하거나 화해하지 않는다.' },
    ],
  },
  wild: {
    name: '상황극',
    english: 'WILD CLASH',
    hint: '두 AI를 같은 상황에 넣습니다. 각자 자기 물건과 방식으로 버팁니다. 때리고 막는 싸움이 아닙니다.',
    unit: '행동',
    rules: '상황극. 둘이 같은 상황에 놓여 있다. 상황을 풀거나, 버티거나, 엉뚱하게 바꿔 놓으면서 겨룬다. 때리고 막는 싸움이 아니다. 상황은 두 사람이 한 행동에 따라 실제로 달라진다.',
    rounds: [
      {
        title: '첫 수',
        opening: '첫 수. 상황에 들어가 네 지참물로 가장 너다운 일을 한다. 상황을 다시 설명하느라 말을 쓰지 않는다.',
        reply: '첫 수. 상대가 방금 한 일 때문에 상황이 조금 달라졌다. 그 상황에서 네 지참물로 가장 너다운 일을 한다.',
      },
      { title: '맞대응', reply: '맞대응. 상대가 벌여 놓은 일을 네 식으로 고치거나, 망치거나, 이용한다. 앞에서 쓰지 않은 방법을 쓴다.' },
      { title: '예상 밖의 결말', reply: '마지막 수. 상황을 아무도 예상하지 못한 쪽으로 끝낸다. 꼭 해결하지 않아도 된다. 듣고 보면 너밖에 할 수 없는 일이어야 한다.' },
    ],
  },
};

/** 세 라운드에 양쪽이 한 번씩 */
export const TURN_COUNT = 6;

export interface Slot {
  round: number;
  side: Side;
  /** 판을 여는 순서인지 */
  opening: boolean;
}

export interface TurnDraft {
  hook: string;
  move: string;
  speech: string;
  action: string;
}

const other = (side: Side): Side => (side === 'a' ? 'b' : 'a');

/** 대결 방식의 규칙. 누가 언제 무엇을 하는지와 대사의 길이를 정한다. LLM 을 부르지 않는다. */
export const BattleModeEngine = {
  /**
   * 먼저 하는 쪽을 뽑고, 그다음부터 한 번씩 주고받는다. 모든 대사가 바로 앞 상대의 말을 받게 된다.
   * 대결 id 로 뽑으므로 끊겼다 이어도 순서가 같다.
   */
  schedule(battleId: string): Slot[] {
    const first: Side = hash(`first:${battleId}`) % 2 ? 'b' : 'a';
    return [1, 2, 3].flatMap((round) => [
      { round, side: first, opening: round === 1 },
      { round, side: other(first), opening: false },
    ]);
  },

  brief(mode: BattleMode, slot: Slot): string {
    const plan = MODES[mode].rounds[slot.round - 1]!;
    return (slot.opening && plan.opening) || plan.reply;
  },

  /** 접수할 수 없는 대사면 이유를 돌려준다 */
  review(draft: TurnDraft, own: readonly Turn[]): string | null {
    const declared = sentences(`${draft.speech} ${draft.action}`).find(declaresVerdict);
    if (declared) return `승패는 심판이 정한다. 이 문장을 빼고 다시 써라: “${clip(declared, 80)}”`;
    if (draft.speech.length > LIMITS.speechMax) return `말이 ${draft.speech.length}자로 너무 길다. ${LIMITS.speech}자 안으로 줄여라.`;
    const said = own.find((t) => similarity(t.speech, draft.speech) >= 0.6 || t.move === draft.move);
    if (said) return `${said.round}라운드에서 이미 쓴 수(${said.move})와 거의 같다. 다른 수를 써라.`;
    const diagnosis = findDiagnosis(`${draft.speech} ${draft.action}`);
    if (diagnosis) return `‘${diagnosis}’처럼 심리나 병을 진단하는 말은 쓸 수 없다.`;
    return null;
  },

  /** 길이를 맞추고, 다시 물어도 남은 승리 선언을 지운다 */
  settle(draft: TurnDraft): TurnDraft & { struck: number } {
    const speech = strikeVerdict(draft.speech);
    const action = strikeVerdict(draft.action);
    return {
      hook: clip(inert(draft.hook).replace(/^[‘“'"]|[’”'"]$/g, ''), 40),
      move: clip(inert(draft.move).replace(/[‘’“”'"]/g, ''), LIMITS.move),
      speech: clip(inert(speech.text).replace(/^[“"]|[”"]$/g, ''), LIMITS.speechMax),
      action: clip(inert(action.text).replace(/^\(|\)$/g, ''), LIMITS.action),
      struck: speech.struck + action.struck,
    };
  },
};
