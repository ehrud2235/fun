import type { ReactNode, Ref } from 'react';
import { MODES } from '../../core/BattleModeEngine';
import { ResultService } from '../../core/ResultService';
import { CRITERIA, CRITERION_KEYS, type BattleRecord, type FighterCard, type Manifestation, type Side, type Tally, type Turn, type Verdict } from '../../core/types';
import { href } from '../router';
import { Avatar, ButtonLink, Cell, Grid, Hand, Origin, Paper, Stamp, Topic } from './parts';

export const SIDE_NAME: Record<Side, string> = { a: '갑', b: '을' };
const SIDES: Side[] = ['a', 'b'];

/** 이번 판에 들고 나온 지참물. 아직 안 나왔으면 검사 중인지, 시작하지 않았는지 적는다. */
export function ItemSheet({ side, card, item, checking, children, ref }: { side: Side; card: FighterCard; item: Manifestation | undefined; checking: boolean; children?: ReactNode; ref?: Ref<HTMLDivElement> }) {
  return (
    <div className="item" ref={ref}>
      <Paper tint={side} className="item-sheet">
        <div className="who">
          <Avatar id={card.id} size={54} />
          <div>
            <p className="hint">{SIDE_NAME[side]}</p>
            <h2>{card.name}</h2>
          </div>
        </div>
        {item ? (
          <>
            <Stamp className="drop">통과</Stamp>
            <p className="item-name">
              <Hand id={card.id}>{item.name}</Hand>
            </p>
            <Grid>
              <Cell label="무엇인가">{item.description}</Cell>
              <Cell label="들고 나온 이유">
                <b>{item.link}</b>
              </Cell>
              <Cell label="이번에 달라진 점">{item.surprise}</Cell>
            </Grid>
            <p className="stage">{item.entrance}</p>
            {children}
          </>
        ) : (
          <p className="item-wait">지참물 검사 {checking ? '중' : '전'}</p>
        )}
      </Paper>
    </div>
  );
}

/** 대사 한 줄. 말은 그 AI 의 손글씨로, 행동은 속기사가 받아 적은 글씨로 쓴다. */
export function TurnSlip({ turn, card, children, ref }: { turn: Turn; card: FighterCard; children?: ReactNode; ref?: Ref<HTMLLIElement> }) {
  return (
    <li ref={ref} className={`turn side-${turn.side}`}>
      <Avatar id={card.id} size={48} />
      <div className="slip">
        <p className="move">
          <span>{card.name}</span> <b>{turn.move}</b>
        </p>
        {turn.speech && (
          <Hand as="p" id={card.id} className="speech">
            {turn.speech}
          </Hand>
        )}
        {turn.action && <p className="stage">{turn.action}</p>}
        {turn.struck > 0 && <p className="hint">승패를 스스로 선언한 문장 {turn.struck}개는 사무국이 지웠습니다.</p>}
        {children}
      </div>
    </li>
  );
}

/** 라운드가 끝날 때마다 코드가 센 사실. 누가 잘했는지는 말하지 않는다. */
export function TallyLine({ tally, record }: { tally: Tally; record: BattleRecord }) {
  const facts = (side: Side) => {
    const { echoed, usedItem } = tally[side];
    return [echoed.length ? `상대 말에서 ${echoed.map((w) => `‘${w}’`).join(', ')} 되받음` : '', usedItem ? '지참물 씀' : ''].filter(Boolean).join(', ') || '기록할 것 없음';
  };
  return (
    <p className="tally">
      <b>{tally.round}회전 집계</b>
      {SIDES.map((side) => (
        <span key={side}>
          {record[side].name}: {facts(side)}
        </span>
      ))}
    </p>
  );
}

const DAY = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** 기록부의 한 줄 */
export function BattleRow({ record, children }: { record: BattleRecord; children?: ReactNode }) {
  const origin = ResultService.origin(record);
  const over = ResultService.complete(record);
  const winner = record.verdict && winnerName(record, record.verdict);
  return (
    <li>
      <div>
        <p className="hint">
          <time dateTime={record.startedAt}>{DAY.format(new Date(record.startedAt))}</time> {MODES[record.mode].name} {origin && <Origin mode={origin} />}
        </p>
        <h3>
          <Topic>{record.topic}</Topic>
        </h3>
        <p className="ledger-pair">
          {SIDES.map((side) => (
            <span key={side}>
              <b>{record[side].name}</b>
              {record.items[side] && (
                <>
                  {' '}
                  <Hand id={record[side].id}>{record.items[side].name}</Hand>
                </>
              )}
            </span>
          ))}
        </p>
        <p className="hint">
          {over ? (record.verdict ? `심판: ${winner ? `${winner} 승` : '무승부'}` : '심판 없이 끝남') : record.status === 'running' ? '진행 중' : `${record.turns.length}번째 대사에서 멈춤`}
          {record.vote && `, 내 표: ${record[record.vote].name}`}
        </p>
      </div>
      <div className="row">
        <ButtonLink kind="line" href={href(over ? 'result' : 'battle', record.id)} aria-label={`${record.topic} ${over ? '결과 보기' : '이어 보기'}`}>
          {over ? '결과 보기' : '이어 보기'}
        </ButtonLink>
        {over && (
          <ButtonLink kind="text" href={href('battle', record.id)} aria-label={`${record.topic} 속기록 보기`}>
            속기록
          </ButtonLink>
        )}
        {children}
      </div>
    </li>
  );
}

export const winnerName = (record: BattleRecord, verdict: Verdict) => (verdict.winner === 'draw' ? null : record[verdict.winner].name);

/** 심판 소견서. 점수와 이유를 함께 적는다. */
export function VerdictSheet({ record, verdict, children }: { record: BattleRecord; verdict: Verdict; children?: ReactNode }) {
  const winner = winnerName(record, verdict);
  return (
    <Paper no="6" title="심판소견서" className="verdict">
      <div className="ruling">
        <p className="ruling-name">
          <span className="hint">심판 판정</span>
          <strong>{winner ? `${winner} 승` : '무승부'}</strong>
          <span className="ruling-total">
            {record.a.name} {verdict.totals.a} : {verdict.totals.b} {record.b.name}
          </span>
        </p>
        <p className="comment">{verdict.comment}</p>
      </div>
      <table className="scores">
        <thead>
          <tr>
            <th scope="col">심사 항목</th>
            <th scope="col">{record.a.name}</th>
            <th scope="col">{record.b.name}</th>
            <th scope="col">이유</th>
          </tr>
        </thead>
        <tbody>
          {CRITERION_KEYS.map((key) => {
            const { a, b, reason } = verdict.scores[key];
            return (
              <tr key={key}>
                <th scope="row">{CRITERIA[key]}</th>
                <td className={`point side-a ${a > b ? 'more' : ''}`}>{a}</td>
                <td className={`point side-b ${b > a ? 'more' : ''}`}>{b}</td>
                <td className="reason">{reason}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ol className="round-notes">
        {verdict.rounds.map((r) => (
          <li key={r.round}>
            <b>
              {r.round}회전, {r.edge === 'even' ? '비슷함' : `${record[r.edge].name} 우세`}
            </b>{' '}
            {r.note}
          </li>
        ))}
      </ol>
      {children}
    </Paper>
  );
}
