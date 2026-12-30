import { useState } from 'react';
import { MODES } from '../../core/BattleModeEngine';
import { exhibitionById } from '../../core/exhibition';
import { ResultService } from '../../core/ResultService';
import { sceneOf, type Scene as SceneData } from '../../core/share';
import type { BattleRecord, Highlight } from '../../core/types';
import { VerdictSheet } from '../components/battle';
import { Avatar, Button, ButtonLink, Hand, JobNote, Origin, Paper, Topic } from '../components/parts';
import { Ballot, Survey } from '../components/reactions';
import { SceneDialog } from '../components/share';
import { go, href } from '../router';
import { fightersOf, store, useJob, useStore } from '../store';

export function Result({ record }: { record: BattleRecord }) {
  const { id, verdict } = record;
  const origin = ResultService.origin(record);
  const job = useJob(`battle:${id}`);
  const { personas } = useStore();
  const show = exhibitionById(id) !== undefined;
  const mine = personas.some((p) => p.origin === 'mine');
  const [scene, setScene] = useState<SceneData | null>(null);
  const again = () => {
    // 그사이 훈련을 더 했으면 지금 모습으로 나간다
    const now = (cardId: string) => fightersOf(personas).find((f) => f.card.id === cardId)?.card;
    go('battle', store.startBattle({ mode: record.mode, topic: record.topic, a: now(record.a.id) ?? record.a, b: now(record.b.id) ?? record.b }));
  };
  return (
    <div className="stack result">
      <div className="head">
        <p>
          {MODES[record.mode].name} 결과 {origin && <Origin mode={origin} long={origin !== 'live'} />}
        </p>
        <h1>
          <Topic>{record.topic}</Topic>
        </h1>
      </div>
      <section className="scenes" aria-label="오늘의 장면">
        {record.highlights.map((h) => (
          <Scene key={h.kind} record={record} highlight={h} onShare={() => setScene(sceneOf(record, h.turnId))} />
        ))}
      </section>
      <Ballot record={record} />
      {verdict ? (
        <VerdictSheet record={record} verdict={verdict} />
      ) : (
        <Paper no="6" title="심판소견서">
          <div className="stack">
            <p>심판 없이 끝난 대결입니다. {record.verdictNote}</p>
            {job ? <JobNote job={job} retry={() => void store.runBattle(id)} /> : <Button onClick={() => void store.runBattle(id)}>심판 다시 부르기</Button>}
          </div>
        </Paper>
      )}
      <Survey record={record} />
      <div className="row">
        {!mine && (
          <ButtonLink className="big" href={href('new')}>
            내 AI 만들기
          </ButtonLink>
        )}
        <Button className="big" kind={mine ? 'solid' : 'line'} onClick={again}>
          {show ? '이 대진으로 직접 붙여 보기' : '같은 대진으로 다시'}
        </Button>
        <ButtonLink kind="line" href={href('match', id)}>
          주제나 상대 바꾸기
        </ButtonLink>
        <ButtonLink kind="line" href={href('battle', id)}>
          속기록 보기
        </ButtonLink>
      </div>
      {scene && <SceneDialog scene={scene} onClose={() => setScene(null)} />}
    </div>
  );
}

/** 남에게 보여 줄 만한 장면 하나 */
function Scene({ record, highlight, onShare }: { record: BattleRecord; highlight: Highlight; onShare: () => void }) {
  const turn = record.turns.find((t) => t.id === highlight.turnId);
  if (!turn) return null;
  const card = record[turn.side];
  return (
    <figure className={`scene paper side-${turn.side}`}>
      <figcaption>
        <Avatar id={card.id} size={48} />
        <span>
          <b>{card.name}</b> {turn.move}
        </span>
      </figcaption>
      <blockquote>
        {highlight.kind === 'line' ? (
          <Hand as="p" id={card.id} className="scene-line">
            {turn.speech}
          </Hand>
        ) : (
          <p className="scene-move">{turn.action}</p>
        )}
      </blockquote>
      <div>
        <p className="hint">
          {highlight.by === 'judge' ? '심판이 고른' : '사무국이 고른'} {highlight.kind === 'line' ? '한마디' : '행동'}: {highlight.why}
        </p>
        <Button kind="text" onClick={onShare} aria-label={`${highlight.kind === 'line' ? '한마디' : '행동'} 장면 내보내기`}>
          장면 내보내기
        </Button>
      </div>
    </figure>
  );
}
