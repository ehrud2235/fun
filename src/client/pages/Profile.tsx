import { useState } from 'react';
import { addTrait, dropTrait, editCatchphrases, editField, editSignature, editTrait, MAX_TRAITS, signatureFits } from '../../core/PersonaService';
import { signatureScene } from '../../core/share';
import { TRAIT_CATEGORIES, type Persona, type PersonaProfile, type Trait, type TraitCategory } from '../../core/types';
import { SignatureForm } from '../components/forms';
import { Avatar, Button, ButtonLink, Cell, Confirm, Editable, Grid, JobNote, Origin, Paper } from '../components/parts';
import { CardShare, SceneDialog } from '../components/share';
import { handStyle } from '../look';
import { go, href } from '../router';
import { store, useJob } from '../store';

export function Profile({ persona }: { persona: Persona }) {
  const { profile, id } = persona;
  const job = useJob(`build:${id}`);
  const mine = persona.origin === 'mine';
  const [sharing, setSharing] = useState(false);
  if (!profile) {
    return (
      <div className="head">
        <h1>{persona.name}</h1>
        <p>아직 정리된 버릇이 없습니다. 훈련실에서 몇 번 이야기하고 나면 여기에 프로필이 생깁니다.</p>
        <p>
          <ButtonLink href={href('train', id)}>훈련실로</ButtonLink>
        </p>
      </div>
    );
  }
  const change = mine ? (next: (p: PersonaProfile) => PersonaProfile) => store.update(id, (p) => (p.profile ? { profile: next(p.profile) } : {})) : undefined;
  return (
    <div className="stack">
      <div className="profile">
        <License persona={persona} profile={profile} change={change} />
        <Item persona={persona} profile={profile} />
        <Traits profile={profile} change={change} />
      </div>
      {sharing && persona.signature && <CardShare persona={persona} onClose={() => setSharing(false)} />}
      {!mine && (
        <div className="row">
          <ButtonLink className="big" href={href('match', id)}>
            {persona.name} 상대로 고르기
          </ButtonLink>
          {persona.origin === 'guest' && (
            <Confirm
              kind="line"
              question="명단에서 빼도 지난 대결 기록은 남습니다."
              yes="명단에서 빼기"
              onYes={() => {
                store.removePersona(id);
                go('lobby');
              }}
            >
              명단에서 빼기
            </Confirm>
          )}
        </div>
      )}
      {mine && (
        <div className="stack">
          <JobNote job={job} retry={() => void store.build(id)} dismiss={() => store.dismiss(`build:${id}`)} />
          <div className="row">
            {persona.signature && <ButtonLink href={href('match', id)}>대결하기</ButtonLink>}
            {persona.signature && !sharing && (
              <Button kind="line" onClick={() => setSharing(true)}>
                선수 카드 보내기
              </Button>
            )}
            <ButtonLink kind="line" href={href('train', id)}>
              더 훈련하기
            </ButtonLink>
            <Button kind="line" disabled={job?.running} onClick={() => void store.build(id)}>
              대화에서 다시 뽑기
            </Button>
            <Confirm
              kind="line"
              question="대화와 프로필이 모두 지워집니다. 되돌릴 수 없습니다."
              yes="AI 지우기"
              onYes={() => {
                store.removePersona(id);
                go('lobby');
              }}
            >
              이 AI 지우기
            </Confirm>
          </div>
        </div>
      )}
    </div>
  );
}

type Change = ((next: (p: PersonaProfile) => PersonaProfile) => void) | undefined;

function License({ persona, profile, change: allowed }: { persona: Persona; profile: PersonaProfile; change: Change }) {
  const [editing, setEditing] = useState(false);
  const change = editing ? allowed : undefined;
  const field = (key: 'headline' | 'speechGuide' | 'obsession' | 'relationship' | 'rivalry', label: string, max: number) => (
    <Editable value={profile[key]} label={label} max={max} multiline={max > 100} locked={profile.locks.includes(key)} onSave={change && ((v) => change((p) => editField(p, key, v)))} />
  );
  return (
    <Paper no="2" title="선수등록증" style={handStyle(persona.id)}>
      <div className="id-row">
        <Avatar id={persona.id} size={96} />
        <div>
          <h1>{persona.name}</h1>
          {field('headline', '한 줄 소개', 80)}
          <Origin mode={profile.provenance.mode} />
        </div>
      </div>
      <Grid>
        <Cell label="말투">{field('speechGuide', '말투', 400)}</Cell>
        <Cell label="입버릇">
          <Editable
            hand
            value={profile.catchphrases.join(' / ')}
            label="입버릇 (빗금으로 나눔)"
            max={200}
            placeholder="없음"
            locked={profile.locks.includes('catchphrases')}
            onSave={change && ((v) => change((p) => editCatchphrases(p, v.split('/'))))}
          />
        </Cell>
        <Cell label="그냥 못 넘어가는 것">{field('obsession', '그냥 못 넘어가는 것', 200)}</Cell>
        <Cell label="반박당하면">{field('rivalry', '반박당하면', 240)}</Cell>
        {profile.relationship && <Cell label="주인">{field('relationship', '주인', 240)}</Cell>}
      </Grid>
      {allowed && (
        <div className="form-actions">
          <Button kind="line" aria-pressed={editing} onClick={() => setEditing(!editing)}>
            {editing ? '다 고쳤습니다' : '등록증 고치기'}
          </Button>
        </div>
      )}
    </Paper>
  );
}

function Item({ persona, profile }: { persona: Persona; profile: PersonaProfile }) {
  const { signature, id } = persona;
  const mine = persona.origin === 'mine';
  const [editing, setEditing] = useState(false);
  const [scene, setScene] = useState(false);
  const key = `item:${id}`;
  const job = useJob(key);
  const note = <JobNote job={job} retry={() => void store.remake(id)} dismiss={() => store.dismiss(key)} />;
  if (!signature) {
    return (
      <Paper no="3" title="지참물신고서" tint="a">
        <div className="stack">
          <p>아직 접수된 지참물이 없습니다. 위 버릇 가운데 하나가 물건으로 굳어서 나옵니다.</p>
          {job ? note : mine && <Button onClick={() => void store.remake(id)}>지참물 신고하기</Button>}
        </div>
      </Paper>
    );
  }
  return (
    <SignatureForm card={{ id, name: persona.name, profile, signature }} onEdit={editing ? (field, value) => store.update(id, (p) => (p.signature ? { signature: editSignature(p.signature, field, value) } : {})) : undefined}>
      {mine && (
        <div className="form-actions">
          {!signatureFits(persona) && <p className="notice">이 지참물의 뿌리였던 버릇이 프로필에서 사라졌습니다. 다시 신고하는 편이 좋습니다.</p>}
          {job ? (
            note
          ) : (
            <div className="row">
              <Button kind="line" onClick={() => void store.remake(id)}>
                다른 지참물로 다시 신고하기
              </Button>
              <Button kind="text" aria-pressed={editing} onClick={() => setEditing(!editing)}>
                {editing ? '다 고쳤습니다' : '문구 고치기'}
              </Button>
              <Button kind="text" onClick={() => setScene(true)}>
                그림으로 내보내기
              </Button>
            </div>
          )}
        </div>
      )}
      {scene && <SignaturePicture card={{ id, name: persona.name, signature }} onClose={() => setScene(false)} />}
    </SignatureForm>
  );
}

function SignaturePicture({ card, onClose }: { card: Parameters<typeof signatureScene>[0]; onClose: () => void }) {
  const [scene] = useState(() => signatureScene(card));
  return <SceneDialog scene={scene} onClose={onClose} />;
}

function Traits({ profile, change }: { profile: PersonaProfile; change: Change }) {
  return (
    <Paper className="habit-list">
      <h2 className="section-title">행동 습관</h2>
      <ul className="traits">
        {profile.traits.map((t) => (
          <TraitItem key={t.id} trait={t} locked={profile.locks.includes(`trait:${t.id}`)} change={change} last={profile.traits.length === 1} />
        ))}
      </ul>
      {change && profile.traits.length < MAX_TRAITS && <AddTrait change={change} />}
    </Paper>
  );
}

function TraitItem({ trait, locked, change, last }: { trait: Trait; locked: boolean; change: Change; last: boolean }) {
  const [draft, setDraft] = useState<{ label: string; behavior: string } | null>(null);
  if (draft && change) {
    return (
      <li>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.label.trim() && draft.behavior.trim()) change((p) => editTrait(p, trait.id, draft));
            setDraft(null);
          }}
        >
          <label className="field">
            습관 이름
            <input value={draft.label} maxLength={60} autoFocus onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
          </label>
          <label className="field">
            언제, 무엇을 하나
            <textarea rows={2} value={draft.behavior} maxLength={240} onChange={(e) => setDraft({ ...draft, behavior: e.target.value })} />
          </label>
          <div className="row">
            <Button type="submit">저장</Button>
            <Button kind="line" onClick={() => setDraft(null)}>
              취소
            </Button>
          </div>
        </form>
      </li>
    );
  }
  return (
    <li>
      <span className="kind">
        {TRAIT_CATEGORIES[trait.category]} {locked && <span className="lock">직접 고침</span>}
      </span>
      <p className="label">{trait.label}</p>
      <p>{trait.behavior}</p>
      {trait.evidence && <p className="proof">근거: {trait.evidence}</p>}
      {change && (
        <div className="row">
          <Button kind="text" className="small" aria-label={`‘${trait.label}’ 고치기`} onClick={() => setDraft({ label: trait.label, behavior: trait.behavior })}>
            고치기
          </Button>
          {!last && (
            <Confirm question="다시 뽑아도 나오지 않습니다." yes="빼기" onYes={() => change((p) => dropTrait(p, trait.id))}>
              이건 아닌데요
            </Confirm>
          )}
        </div>
      )}
    </li>
  );
}

function AddTrait({ change }: { change: NonNullable<Change> }) {
  const [category, setCategory] = useState<TraitCategory>('quirk');
  const [label, setLabel] = useState('');
  const [behavior, setBehavior] = useState('');
  return (
    <details>
      <summary>빠진 습관 적기</summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          change((p) => addTrait(p, { category, label, behavior }));
          setLabel('');
          setBehavior('');
        }}
      >
        <label className="field">
          분류
          <select value={category} onChange={(e) => setCategory(e.target.value as TraitCategory)}>
            {Object.entries(TRAIT_CATEGORIES).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          습관 이름
          <input value={label} maxLength={60} placeholder="예: 숫자 뒤에 꼭 물음표를 붙인다" onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label className="field">
          언제, 무엇을 하나
          <textarea rows={2} value={behavior} maxLength={240} onChange={(e) => setBehavior(e.target.value)} />
        </label>
        <Button type="submit" disabled={!label.trim() || !behavior.trim()}>
          적어 넣기
        </Button>
      </form>
    </details>
  );
}
