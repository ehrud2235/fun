import { useEffect, useState } from 'react';
import { CardError, decodeCard } from '../../core/share';
import type { FighterCard } from '../../core/types';
import { SignatureForm } from '../components/forms';
import { Avatar, Button, ButtonLink, Hand, Origin, Paper } from '../components/parts';
import { useDraft } from '../draft';
import { go, href } from '../router';
import { store, useStore } from '../store';

/** 받은 카드 등록. 링크로 열면 코드가 이미 들어 있다. */
export function CardIntake({ code }: { code: string }) {
  const [draft, setDraft] = useDraft('card');
  const [linked, setLinked] = useState(code);
  const text = linked || draft;
  const setText = (value: string) => {
    setLinked('');
    setDraft(value);
  };
  const [card, setCard] = useState<FighterCard | null>(null);
  const [problem, setProblem] = useState('');

  const read = (value: string) =>
    decodeCard(value).then(
      (found) => {
        setCard(found);
        setProblem('');
      },
      (error: unknown) => {
        setCard(null);
        setProblem(error instanceof CardError ? error.message : '카드를 읽지 못했습니다.');
      },
    );
  useEffect(() => {
    if (code) void read(code);
  }, [code]);

  if (card) return <Received card={card} back={() => setCard(null)} done={() => setText('')} />;
  return (
    <Paper title="받은 카드 등록" className="apply">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void read(text);
        }}
      >
        <label className="field">
          카드 코드
          <textarea rows={5} value={text} placeholder="PC1.으로 시작하는 글을 붙여 넣으세요" onChange={(e) => setText(e.target.value)} />
          <small>친구가 프로필 화면의 ‘선수 카드 보내기’에서 만든 글입니다. 앞뒤에 다른 말이 섞여 있어도 됩니다.</small>
        </label>
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <div className="row">
          <Button type="submit">카드 확인</Button>
          <ButtonLink kind="line" href={href('lobby')}>
            로비로
          </ButtonLink>
        </div>
      </form>
    </Paper>
  );
}

const KNOWN = {
  mine: '내 AI의 카드입니다. 친구에게 보내는 글이라 여기에 등록하지 않아도 됩니다.',
  sample: '제작진 예시 선수입니다. 이미 명단에 있습니다.',
  guest: '전에 받은 적이 있는 선수입니다. 등록하면 새 카드로 바뀝니다.',
};

function Received({ card, back, done }: { card: FighterCard; back: () => void; done: () => void }) {
  useStore();
  const known = store.persona(card.id)?.origin;
  const fresh = known === undefined || known === 'guest';
  return (
    <div className="stack">
      <div className="head">
        <p>선수 카드가 도착했습니다</p>
        <h1>{card.name}</h1>
        <p>{card.profile.headline}</p>
      </div>
      {known && <p className="notice">{KNOWN[known]}</p>}
      <div className="row">
        {fresh ? (
          <Button
            className="big"
            onClick={() => {
              done();
              store.enlist(card);
              go('match', card.id);
            }}
          >
            선수로 등록하고 붙어 보기
          </Button>
        ) : (
          <ButtonLink className="big" href={href('match', card.id)}>
            대결 준비로
          </ButtonLink>
        )}
        <Button kind="line" onClick={back}>
          다른 카드 넣기
        </Button>
      </div>
      <div className="profile">
        <Paper title="선수등록증" no="2">
          <div className="id-row">
            <Avatar id={card.id} size={72} />
            <div>
              {card.intro && <p>{card.intro}</p>}
              {card.profile.catchphrases.length > 0 && (
                <p>
                  <Hand id={card.id}>{card.profile.catchphrases.join(' / ')}</Hand>
                </p>
              )}
              <Origin mode={card.profile.provenance.mode} />
            </div>
          </div>
          <ul className="traits">
            {card.profile.traits.map((t) => (
              <li key={t.id}>
                <p className="label">{t.label}</p>
                <p>{t.behavior}</p>
              </li>
            ))}
          </ul>
        </Paper>
        <SignatureForm card={card} />
      </div>
    </div>
  );
}
