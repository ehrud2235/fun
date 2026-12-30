import { useMemo, useState } from 'react';
import { ResultService, type Report } from '../../core/ResultService';
import { ANSWERS, ORIGIN_NOTE, REACTIONS, SURVEY, type Answer, type Origin as Source, type Reaction, type SurveyId } from '../../core/types';
import { BattleRow } from '../components/battle';
import { ButtonLink, Confirm, Origin, Paper } from '../components/parts';
import { CopyButton } from '../components/share';
import { platform } from '../platform';
import { href } from '../router';
import { store, useStore } from '../store';

const SOURCES: Source[] = ['live', 'mock', 'handmade'];

export function Records() {
  const { battles } = useStore();
  return (
    <div className="stack">
      <div className="head">
        <h1>기록</h1>
        <p>대결과 반응은 이 브라우저에만 저장됩니다.</p>
      </div>
      {battles.length ? (
        <Paper>
          <ul className="ledger">
            {battles.map((b) => (
              <BattleRow key={b.id} record={b}>
                <Confirm question="속기록과 반응이 함께 지워집니다." yes="지우기" onYes={() => store.removeBattle(b.id)}>
                  지우기
                </Confirm>
              </BattleRow>
            ))}
          </ul>
        </Paper>
      ) : (
        <Paper>
          <div className="stack">
            <p>아직 치른 대결이 없습니다.</p>
            <div>
              <ButtonLink href={href('match')}>대결 준비로</ButtonLink>
            </div>
          </div>
        </Paper>
      )}
      <Reactions />
    </div>
  );
}

/** 반응 집계. 실제 AI 대결과 시연에 대한 반응을 섞지 않는다. */
function Reactions() {
  const { battles } = useStore();
  const reports = useMemo(() => ResultService.report(battles), [battles]);
  const used = SOURCES.filter((s) => reports[s].battles > 0);
  const [showText, setShowText] = useState(false);
  if (!used.length) return null;
  const json = () => JSON.stringify(ResultService.evaluation(battles), null, 2);
  const row = (label: string, value: (r: Report) => number) => (
    <tr key={label}>
      <th scope="row">{label}</th>
      {used.map((s) => (
        <td key={s}>{value(reports[s])}</td>
      ))}
    </tr>
  );
  return (
    <Paper no="8" title="반응집계표" className="report">
      <p>
        내가 남긴 도장, 투표, 후기를 모은 것입니다. 심판 점수는 들어 있지 않습니다. <b>LIVE 칸만 실제 AI 대결에 대한 평가입니다.</b>
      </p>
      <table className="scores counts">
        <thead>
          <tr>
            <th scope="col">누가 쓴 대결인가</th>
            {used.map((s) => (
              <th key={s} scope="col" title={ORIGIN_NOTE[s]}>
                <Origin mode={s} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {row('대결', (r) => r.battles)}
          {row('끝까지 간 대결', (r) => r.finished)}
          {(Object.entries(REACTIONS) as [Reaction, string][]).map(([key, label]) => row(`도장: ${label}`, (r) => r.reactions[key]))}
          {row('내 투표', (r) => r.votes.total)}
          {row('심판과 같은 쪽', (r) => r.votes.same)}
        </tbody>
      </table>
      <h3 className="section-title">관람후기</h3>
      <table className="scores counts">
        <thead>
          <tr>
            <th scope="col">네 / 글쎄요 / 아니요</th>
            {used.map((s) => (
              <th key={s} scope="col">
                <Origin mode={s} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.entries(SURVEY) as [SurveyId, string][]).map(([key, question]) => (
            <tr key={key}>
              <th scope="row">{question}</th>
              {used.map((s) => (
                <td key={s}>{(Object.keys(ANSWERS) as Answer[]).map((a) => reports[s].survey[key][a]).join(' / ')}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="form-actions">
        <div className="row">
          {platform.canDownload && (
            <ButtonLink kind="line" download="persona-clash-evaluation.json" href={`data:application/json;charset=utf-8,${encodeURIComponent(json())}`}>
              평가 파일 내려받기
            </ButtonLink>
          )}
          <CopyButton copy={() => navigator.clipboard.writeText(json())} onFail={() => setShowText(true)}>
            평가 복사
          </CopyButton>
        </div>
        {showText && <textarea readOnly rows={8} value={json()} aria-label="평가 글" onFocus={(e) => e.target.select()} />}
        <p className="hint">숫자와 날짜, 대결 방식, 쓴 모델만 들어갑니다. AI 이름, 주제, 대사, 훈련 대화는 들어가지 않습니다.</p>
      </div>
    </Paper>
  );
}
