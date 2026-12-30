import { useId, useMemo, useState } from 'react';
import { MODES } from '../../core/BattleModeEngine';
import { screenInput } from '../../core/safety';
import { TOPICS } from '../../core/topics';
import { LIMITS, type BattleMode, type Side } from '../../core/types';
import { SIDE_NAME } from '../components/battle';
import { Avatar, Button, ButtonLink, Hand, Origin, Paper } from '../components/parts';
import { useDraft } from '../draft';
import { go, href } from '../router';
import { fightersOf, store, useStore, type Fighter } from '../store';

const GROUPS: [Fighter['origin'], string][] = [
  ['mine', '내 AI'],
  ['guest', '받은 AI'],
  ['sample', '제작진 예시'],
];
const other = (side: Side): Side => (side === 'a' ? 'b' : 'a');
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/** 처음 채워 둘 두 자리. id 는 선수 번호이거나 다시 붙일 대결 번호다. */
function firstPair(fighters: Fighter[], id: string): Record<Side, string> {
  const has = (x: string | undefined) => fighters.find((f) => f.card.id === x);
  const before = store.battle(id);
  const mine = fighters.find((f) => f.origin === 'mine');
  const wanted = has(id);
  const a = has(before?.a.id) ?? (wanted?.origin === 'mine' ? wanted : (mine ?? pick(fighters.filter((f) => f.card.id !== id))!));
  const rest = fighters.filter((f) => f.card.id !== a.card.id);
  const b = [has(before?.b.id), wanted].find((f) => f && f !== a) ?? pick(rest.filter((f) => f.origin === 'sample')) ?? rest[0]!;
  return { a: a.card.id, b: b.card.id };
}

export function Match({ id }: { id: string }) {
  const { personas, status } = useStore();
  const fighters = useMemo(() => fightersOf(personas), [personas]);
  const [pair, setPair] = useState(() => firstPair(fighters, id));
  const [mode, setMode] = useState<BattleMode>(() => store.battle(id)?.mode ?? 'verbal');
  const [topic, setTopic] = useDraft('topic');
  const [problem, setProblem] = useState('');
  const [ideas, setIdeas] = useState(0);
  const topicId = useId();

  const find = (side: Side) => fighters.find((f) => f.card.id === pair[side]) ?? fighters[side === 'a' ? 0 : 1]!;
  // 상대편에 있던 선수를 고르면 자리를 맞바꾼다
  const choose = (side: Side, chosen: string) => setPair(chosen === pair[other(side)] ? { a: pair.b, b: pair.a } : { ...pair, [side]: chosen });
  const suggestions = TOPICS[mode].slice(ideas, ideas + 4);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const text = topic.trim();
        const reason = text ? screenInput(text) : '주제를 적거나 아래에서 골라 주세요.';
        if (reason) return setProblem(reason);
        setTopic('');
        go('battle', store.startBattle({ mode, topic: text, a: find('a').card, b: find('b').card }));
      }}
    >
      <Paper no="4" title="대진신청서" className="match">
        <div className="pair">
          {(['a', 'b'] as const).map((side) => (
            <Corner key={side} side={side} fighter={find(side)} fighters={fighters} onChoose={(chosen) => choose(side, chosen)} />
          ))}
        </div>
        {!fighters.some((f) => f.origin === 'mine') && (
          <p className="notice">
            지참물까지 받은 내 AI가 아직 없습니다. 예시끼리 먼저 붙여 봐도 됩니다. <a href={href('lobby')}>내 AI 만들러 가기</a>
          </p>
        )}
        <fieldset className="modes">
          <legend>대결 방식</legend>
          {(Object.keys(MODES) as BattleMode[]).map((m) => (
            <label key={m} className="mode">
              <input
                type="radio"
                name="mode"
                checked={mode === m}
                onChange={() => {
                  setMode(m);
                  setIdeas(0);
                }}
              />
              <span>
                <b>{MODES[m].name}</b> <small>{MODES[m].english}</small>
                <span>{MODES[m].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="topic">
          <label className="field" htmlFor={topicId}>
            {mode === 'verbal' ? '무엇을 두고 싸우나' : '어떤 상황에 넣나'}
          </label>
          <input
            id={topicId}
            value={topic}
            maxLength={LIMITS.topic}
            autoComplete="off"
            placeholder={mode === 'verbal' ? '직접 적거나 아래에서 고르세요' : '예: 회식 자리에서 건배사를 시켰다'}
            aria-describedby={`${topicId}-problem`}
            onChange={(e) => {
              setTopic(e.target.value);
              setProblem('');
            }}
          />
          <div className="starters">
            {suggestions.map((t) => (
              <button
                key={t.text}
                type="button"
                className="chip"
                onClick={() => {
                  setTopic(t.text);
                  setProblem('');
                }}
              >
                {t.text}
              </button>
            ))}
            <Button kind="text" onClick={() => setIdeas((ideas + 4) % TOPICS[mode].length)}>
              다른 주제 보기
            </Button>
          </div>
          <p id={`${topicId}-problem`} role="alert">
            {problem}
          </p>
        </div>
        <div className="form-actions">
          <Button type="submit" className="big">
            접수하고 대결 시작
          </Button>
          {status?.mode === 'live' && <p className="hint">한 판에 실제 AI를 아홉 번 부르므로 몇 분 걸릴 수 있습니다. 대사가 규칙에 어긋나면 다시 쓰게 하느라 몇 번 더 부릅니다.</p>}
        </div>
      </Paper>
    </form>
  );
}

function Corner({ side, fighter, fighters, onChoose }: { side: Side; fighter: Fighter; fighters: Fighter[]; onChoose: (id: string) => void }) {
  const { card, origin } = fighter;
  return (
    <div className={`corner side-${side}`}>
      <label className="field">
        {SIDE_NAME[side]}
        <select value={card.id} onChange={(e) => onChoose(e.target.value)}>
          {GROUPS.map(([key, label]) => {
            const list = fighters.filter((f) => f.origin === key);
            return (
              list.length > 0 && (
                <optgroup key={key} label={label}>
                  {list.map((f) => (
                    <option key={f.card.id} value={f.card.id}>
                      {f.card.name}
                    </option>
                  ))}
                </optgroup>
              )
            );
          })}
        </select>
      </label>
      <div className="who">
        <Avatar id={card.id} size={72} />
        <div>
          <p>{card.profile.headline}</p>
          <p className="corner-item">
            <Hand id={card.id}>{card.signature.name}</Hand>
          </p>
          <p className="hint">{card.signature.tagline}</p>
          {origin === 'sample' && <Origin mode="handmade" />}
        </div>
      </div>
      <div>
        <ButtonLink kind="text" href={href('profile', card.id)}>
          어떤 AI인지 보기
        </ButtonLink>
      </div>
    </div>
  );
}
