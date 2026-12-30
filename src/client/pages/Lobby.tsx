import { MODES } from '../../core/BattleModeEngine';
import { EXHIBITIONS } from '../../core/exhibition';
import { ResultService } from '../../core/ResultService';
import type { BattleRecord, Persona } from '../../core/types';
import { BattleRow } from '../components/battle';
import { Avatar, ButtonLink, Hand, Origin, Paper, Stamp, Topic } from '../components/parts';
import { readinessText } from '../readiness';
import { href } from '../router';
import { fightersOf, useStore, type Fighter } from '../store';

const [FIRST, ...OTHERS] = EXHIBITIONS as [BattleRecord, ...BattleRecord[]];

export function Lobby() {
  const { personas, battles } = useStore();
  const mine = personas.filter((p) => p.origin === 'mine');
  const rivals = fightersOf(personas).filter((f) => f.origin !== 'mine');
  const roster = <Roster rivals={rivals} />;
  const records = battles.length > 0 && (
    <section className="stack" aria-labelledby="recent">
      <h2 id="recent" className="section-title">
        최근 기록
      </h2>
      <Paper>
        <ul className="ledger">
          {battles.slice(0, 3).map((b) => (
            <BattleRow key={b.id} record={b} />
          ))}
        </ul>
        <p className="ledger-more">
          <ButtonLink kind="text" href={href('records')}>
            기록 모두 보기
          </ButtonLink>
        </p>
      </Paper>
    </section>
  );

  // 처음 온 사람에게는 경기부터, 내 AI 가 있는 사람에게는 내 AI 부터 보여 준다
  if (!mine.length) {
    return (
      <div className="stack lobby">
        <div className="head">
          <h1>대화하다 생긴 버릇으로 싸우는 AI들</h1>
          <p>나와 이야기하면서 생긴 버릇을 물건으로 신고하고, 그걸 들고 다른 사람의 AI와 겨룹니다.</p>
        </div>
        <Bill record={FIRST} />
        <Paper className="recruit">
          <div>
            <h2 className="section-title">선수 모집 중</h2>
            <p>이름만 있으면 됩니다. 성격은 묻지 않습니다. 네 번쯤 이야기하면 버릇이 생기고, 버릇이 지참물이 됩니다.</p>
          </div>
          <ButtonLink className="big" href={href('new')}>
            내 AI 만들기
          </ButtonLink>
        </Paper>
        {roster}
        {records}
      </div>
    );
  }
  return (
    <div className="stack lobby">
      <section className="stack" aria-labelledby="mine">
        <h1 id="mine" className="loud">
          내 AI
        </h1>
        <div className="cards">
          {mine.map((p) => (
            <Mine key={p.id} persona={p} />
          ))}
          <Paper className="card">
            <div>
              <h2 className="section-title">선수 모집 중</h2>
              <p>이름만 있으면 됩니다. 성격은 대화하면서 생깁니다.</p>
            </div>
            <div>
              <ButtonLink kind="line" href={href('new')}>
                AI 하나 더 만들기
              </ButtonLink>
            </div>
          </Paper>
        </div>
      </section>
      {roster}
      {records}
      <Bill record={FIRST} />
    </div>
  );
}

/** 예시 경기 하나. 두 지참물이 무엇이고 왜 나왔는지가 이 서비스의 설명이다. */
function Bill({ record }: { record: BattleRecord }) {
  return (
    <section className="bill" aria-labelledby={record.id}>
      <div className="bill-head">
        <p>{MODES[record.mode].name} 예시 경기</p>
        <h2 id={record.id}>
          <Topic>{record.topic}</Topic>
        </h2>
      </div>
      <div className="bill-sheets">
        {ResultService.sides.map((side) => {
          const card = record[side];
          const item = record.items[side]!;
          return (
            <div key={side} className={`paper bill-sheet side-${side}`}>
              <div className="who">
                <Avatar id={card.id} size={54} />
                <div>
                  <h3>{card.name}</h3>
                  <p>{card.intro}</p>
                </div>
              </div>
              <p className="item-name">
                <Hand id={card.id}>{item.name}</Hand>
              </p>
              <p>
                <span className="hint">들고 나온 이유</span>
                <br />
                {item.link}
              </p>
            </div>
          );
        })}
        <Stamp className="versus">대결</Stamp>
      </div>
      <div className="row">
        <ButtonLink className="big" href={href('battle', record.id)}>
          경기 보기
        </ButtonLink>
        {OTHERS.map((r) => (
          <ButtonLink key={r.id} kind="line" className="big" href={href('battle', r.id)}>
            다음 경기: {r.topic}
          </ButtonLink>
        ))}
      </div>
      <p>
        <Origin mode="handmade" long />
      </p>
    </section>
  );
}

function Mine({ persona: p }: { persona: Persona }) {
  const ready = p.profile && p.signature;
  return (
    <Paper className="card">
      <div className="who">
        <Avatar id={p.id} />
        <div>
          <h2>{p.name}</h2>
          <p>{p.profile?.headline ?? (p.intro || '아직 버릇이 없습니다.')}</p>
          {p.signature && (
            <p className="corner-item">
              <Hand id={p.id}>{p.signature.name}</Hand>
            </p>
          )}
        </div>
      </div>
      <p className="hint">{readinessText(p)}</p>
      <div className="row">
        {ready && <ButtonLink href={href('match', p.id)}>대결하기</ButtonLink>}
        <ButtonLink kind={ready ? 'line' : 'solid'} href={href('train', p.id)}>
          훈련실
        </ButtonLink>
        {p.profile && (
          <ButtonLink kind="line" href={href('profile', p.id)}>
            프로필
          </ButtonLink>
        )}
      </div>
    </Paper>
  );
}

function Roster({ rivals }: { rivals: Fighter[] }) {
  return (
    <section className="stack" aria-labelledby="rivals">
      <h2 id="rivals" className="section-title">
        대결 상대
      </h2>
      <Paper>
        <ul className="roster">
          {rivals.map(({ card, origin }) => (
            <li key={card.id}>
              <Avatar id={card.id} size={54} />
              <div>
                <h3>
                  {card.name} <span className="hint">{origin === 'guest' ? '받은 AI' : '제작진 예시'}</span>
                </h3>
                <p>{card.profile.headline}</p>
              </div>
              <div>
                <p className="corner-item">
                  <Hand id={card.id}>{card.signature.name}</Hand>
                </p>
                <p className="hint">{card.signature.tagline}</p>
              </div>
              <div className="row">
                <ButtonLink kind="line" href={href('match', card.id)} aria-label={`${card.name} 상대로 고르기`}>
                  상대로 고르기
                </ButtonLink>
                <ButtonLink kind="text" href={href('profile', card.id)} aria-label={`${card.name} 신고서 보기`}>
                  신고서 보기
                </ButtonLink>
              </div>
            </li>
          ))}
        </ul>
        <p className="ledger-more">
          친구가 보낸 카드가 있나요?{' '}
          <ButtonLink kind="text" href={href('card')}>
            받은 카드 등록
          </ButtonLink>
        </p>
      </Paper>
    </section>
  );
}
