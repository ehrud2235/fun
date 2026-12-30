import { ANSWERS, REACTIONS, SURVEY, type Answer, type BattleRecord, type Reaction, type Side, type SurveyId } from '../../core/types';
import { store } from '../store';
import { Avatar, Button, Paper } from './parts';

const SIDES: Side[] = ['a', 'b'];

/** 지참물과 대사마다 찍는 도장. ‘보여주고 싶음’을 찍으면 내보내기가 나온다. */
export function Stamps({ record, on, about, onShare }: { record: BattleRecord; on: string; about: string; onShare: () => void }) {
  const given = record.reactions[on] ?? [];
  return (
    <div className="stamps" role="group" aria-label={`${about}에 도장 찍기`}>
      {(Object.entries(REACTIONS) as [Reaction, string][]).map(([key, text]) => (
        <button key={key} type="button" aria-pressed={given.includes(key)} onClick={() => store.stamp(record.id, on, key)}>
          <span>{text}</span>
        </button>
      ))}
      {given.includes('share') && (
        <Button kind="text" className="small" onClick={onShare}>
          장면 내보내기
        </Button>
      )}
    </div>
  );
}

/** 심판과 상관없는 내 한 표 */
export function Ballot({ record }: { record: BattleRecord }) {
  const { vote, verdict } = record;
  const winner = verdict?.winner;
  return (
    <section className="ballot" aria-label="내 투표">
      <h2 className="section-title">누가 더 재미있었나요?</h2>
      <div className="ballot-sides">
        {SIDES.map((side) => (
          <button key={side} type="button" className={`side-${side}`} aria-pressed={vote === side} onClick={() => store.vote(record.id, side)}>
            <Avatar id={record[side].id} size={44} />
            <span>{record[side].name}</span>
          </button>
        ))}
      </div>
      <p className="hint" role="status">
        {!vote
          ? '심판 판정에는 영향을 주지 않습니다.'
          : !winner || winner === 'draw'
            ? `내 표는 ${record[vote].name}에게 갔습니다.`
            : winner === vote
              ? `심판도 ${record[vote].name}의 손을 들었습니다.`
              : `내 표는 ${record[vote].name}, 심판은 ${record[winner].name}입니다. 둘 다 접수했습니다.`}
      </p>
    </section>
  );
}

/** 지시서 13장이 묻는 네 가지 */
export function Survey({ record }: { record: BattleRecord }) {
  const done = Object.keys(record.survey).length;
  return (
    <Paper no="7" title="관람후기" className="survey" foot={false}>
      <p>네 가지만 여쭙니다. 답은 이 브라우저에만 남고, 기록 화면에서 직접 내보낼 때만 나갑니다.</p>
      <div className="questions">
        {(Object.entries(SURVEY) as [SurveyId, string][]).map(([id, question]) => (
          <fieldset key={id}>
            <legend>{question}</legend>
            <div className="row">
              {(Object.entries(ANSWERS) as [Answer, string][]).map(([answer, text]) => (
                <label key={answer} className="choice">
                  <input type="radio" name={`${record.id}-${id}`} checked={record.survey[id] === answer} onChange={() => store.survey(record.id, id, answer)} />
                  <span>{text}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="hint" role="status">
        {done === 4 && '네 문항을 모두 적었습니다. 고맙습니다.'}
      </p>
    </Paper>
  );
}
