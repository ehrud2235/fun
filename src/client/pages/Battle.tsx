import { Fragment, useEffect, useRef, useState } from 'react';
import { BattleModeEngine, MODES, TURN_COUNT } from '../../core/BattleModeEngine';
import { ResultService } from '../../core/ResultService';
import { sceneOf, type Scene } from '../../core/share';
import { josa } from '../../core/text';
import type { BattleRecord } from '../../core/types';
import { ItemSheet, TallyLine, TurnSlip } from '../components/battle';
import { Button, ButtonLink, JobNote, Origin, Paper, Topic } from '../components/parts';
import { Stamps } from '../components/reactions';
import { SceneDialog } from '../components/share';
import { readingTime, usePlayback } from '../playback';
import { href } from '../router';
import { store, useJob } from '../store';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const visible = (el: Element | undefined) => {
  if (!el) return true;
  const { top, bottom } = el.getBoundingClientRect();
  return bottom > 0 && top < innerHeight;
};

/** 대결장. 지참물 두 장이 나오고, 그 아래에 속기록이 한 줄씩 쌓인다. */
export function Battle({ record, fromStart }: { record: BattleRecord; fromStart: boolean }) {
  const { id, items, turns } = record;
  const job = useJob(`battle:${id}`);
  const beats = [items.a, items.b, ...turns].filter((x) => x !== undefined);
  const times = beats.map((x) => readingTime('speech' in x ? x.speech + x.action : x.name + x.description + x.link));
  const { shown, waiting, next, all, restart } = usePlayback(times, fromStart);
  const refs = useRef<(HTMLElement | null)[]>([]);
  const past = useRef(shown);
  const [scene, setScene] = useState<Scene | null>(null);

  // 보던 자리를 따라 내려간다. 사용자가 다른 곳을 보고 있으면 건드리지 않는다.
  useEffect(() => {
    const before = past.current;
    past.current = shown;
    if (shown === before + 1 && visible(refs.current[before - 1] ?? undefined)) refs.current[shown - 1]?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }, [shown]);

  const plan = MODES[record.mode];
  const said = turns.slice(0, Math.max(0, shown - 2));
  const over = ResultService.complete(record) && !waiting;
  const running = job?.running ?? false;
  const upcoming = BattleModeEngine.schedule(id)[turns.length];
  const origin = ResultService.origin(record);

  return (
    <div className="stack battle">
      <div className="head">
        <p>
          {plan.name} {origin && <Origin mode={origin} long={origin !== 'live'} />}
        </p>
        <h1>
          <Topic>{record.topic}</Topic>
        </h1>
      </div>
      <section className="items" aria-label="지참물">
        {ResultService.sides.map((side, i) => (
          <ItemSheet key={side} side={side} card={record[side]} item={shown > i ? items[side] : undefined} checking={running || items[side] !== undefined} ref={(el) => void (refs.current[i] = el)}>
            <Stamps record={record} on={`item-${side}`} about={`${record[side].name}의 지참물`} onShare={() => setScene(sceneOf(record, `item-${side}`))} />
          </ItemSheet>
        ))}
      </section>
      {(said.length > 0 || turns.length > 0) && (
        <Paper no="5" title="속기록" className="transcript" foot={over}>
          <ol className="turns" aria-live="polite">
            {said.map((turn, i) => {
              const tally = i % 2 ? record.tallies.find((t) => t.round === turn.round) : undefined;
              return (
                <Fragment key={turn.id}>
                  {i % 2 === 0 && (
                    <li className="round">
                      <h3>
                        {turn.round}회전 <span>{plan.rounds[turn.round - 1]?.title}</span>
                      </h3>
                    </li>
                  )}
                  <TurnSlip turn={turn} card={record[turn.side]} ref={(el) => void (refs.current[i + 2] = el)}>
                    <Stamps record={record} on={turn.id} about={`${record[turn.side].name}의 ‘${turn.move}’`} onShare={() => setScene(sceneOf(record, turn.id))} />
                  </TurnSlip>
                  {tally && (
                    <li>
                      <TallyLine tally={tally} record={record} />
                    </li>
                  )}
                </Fragment>
              );
            })}
          </ol>
        </Paper>
      )}
      <div className="controls">
        {waiting ? (
          <>
            <Button onClick={next}>다음</Button>
            <Button kind="line" onClick={all}>
              끝까지 펼치기
            </Button>
            {running && <span className="hint">대결은 뒤에서 계속 진행되고 있습니다.</span>}
          </>
        ) : running ? (
          <JobNote job={job} />
        ) : over ? (
          <>
            <ButtonLink className="big" href={href('result', id)}>
              판정 보기
            </ButtonLink>
            <Button
              kind="line"
              onClick={() => {
                restart();
                scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
              }}
            >
              처음부터 다시 보기
            </Button>
          </>
        ) : (
          <div className="problem" role="alert">
            <p>
              {record.problem?.message ?? '멈춰 둔 대결입니다.'}
              {turns.length > 0 && upcoming && ` ${turns.length}번째 대사까지 저장되어 있고, ${josa(record[upcoming.side].name, '이/가')} 말할 차례입니다.`}
            </p>
            <div className="row">
              <Button onClick={() => void store.runBattle(id)}>{beats.length ? `이어서 하기 (남은 대사 ${TURN_COUNT - turns.length}개)` : '다시 시작하기'}</Button>
              <ButtonLink kind="line" href={href('match', id)}>
                주제를 바꿔 새로 하기
              </ButtonLink>
            </div>
          </div>
        )}
      </div>
      {scene && <SceneDialog scene={scene} onClose={() => setScene(null)} />}
    </div>
  );
}
