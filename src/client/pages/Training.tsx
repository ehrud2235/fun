import { useEffect, useMemo, useRef, useState } from 'react';
import { PersonaFingerprintEngine } from '../../core/PersonaFingerprintEngine';
import { personaLines } from '../../core/PersonaService';
import { parseTalk, toLines } from '../../core/TrainingService';
import { LIMITS, type Persona, type Signal } from '../../core/types';
import { Button, ButtonLink, Confirm, Hand, JobNote, Origin, Paper } from '../components/parts';
import { useDraft } from '../draft';
import { exchangesLeft, sinceProfile } from '../readiness';
import { href } from '../router';
import { store, useJob } from '../store';

const STARTERS = ['오늘 저녁 뭐 먹지?', '이거 살까 말까 3일째 고민 중이야', '상사가 ‘네’라고만 답했어. 화난 걸까?', '잠이 안 와. 아무 얘기나 해 줘'];
const ORDERS = ['반말로 해', '숫자로 말해', '맞장구치지 말고 반박해', '사과부터 하고 말해', '거창하게 말해', '괄호로 설명을 달아', '짧게 말해'];

export function Training({ persona }: { persona: Persona }) {
  return (
    <>
      <div className="head">
        <h1>{persona.name} 훈련실</h1>
        <p>아무 이야기나 하면 됩니다. 마음에 드는 답에는 ○, 아닌 답에는 ×를 치고, 고칠 점은 지시로 남기세요. 다음 답부터 반영됩니다.</p>
      </div>
      <div className="training">
        <Chat persona={persona} />
        <div className="aside" id="tools">
          <Build persona={persona} />
          <Habits persona={persona} />
          <Directives persona={persona} />
          <Materials persona={persona} />
        </div>
      </div>
    </>
  );
}

/* ---------- 대화 ---------- */

function Chat({ persona }: { persona: Persona }) {
  const key = `train:${persona.id}`;
  const job = useJob(key);
  const [text, setText] = useDraft(`talk-${persona.id}`);
  const end = useRef<HTMLDivElement>(null);
  const count = persona.messages.length;
  const seen = useRef(count);

  useEffect(() => {
    if (seen.current === count && !job?.running) return;
    seen.current = count;
    end.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [count, job?.running]);

  const send = (value: string) => {
    if (job?.running || !value.trim()) return;
    setText('');
    void store.send(persona.id, value);
  };
  const unanswered = persona.messages.at(-1)?.role === 'user' && !job?.running;

  return (
    <section aria-label="대화">
      <div className={`log ${count ? '' : 'empty'}`} aria-live="polite">
        {!count && (
          <div className="stack">
            <p>아직 나눈 이야기가 없습니다. 평소에 하던 이야기를 꺼내 보세요.</p>
            <div className="starters">
              {STARTERS.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {persona.messages.map((m) => (
          <div key={m.id} className={`bubble ${m.role}`}>
            {m.role === 'user' ? (
              m.text
            ) : (
              <>
                <Hand id={persona.id}>{m.text}</Hand>
                <div className="marks">
                  <Mark on={m.reaction === 'like'} label="좋아요" onClick={() => store.react(persona.id, m.id, 'like')}>
                    <circle cx="12" cy="12" r="8" />
                  </Mark>
                  <Mark on={m.reaction === 'dislike'} label="별로예요" onClick={() => store.react(persona.id, m.id, 'dislike')}>
                    <path d="M5 5l14 14M19 5L5 19" />
                  </Mark>
                  {m.provenance && <Origin mode={m.provenance.mode} />}
                </div>
              </>
            )}
          </div>
        ))}
        <JobNote job={job} retry={() => void store.answer(persona.id)} dismiss={() => store.dismiss(key)} />
        {unanswered && !job?.problem && (
          <p>
            <Button kind="line" onClick={() => void store.answer(persona.id)}>
              대답 받기
            </Button>
          </p>
        )}
        <div ref={end} />
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <label className="hidden" htmlFor="talk">
          {persona.name}에게 할 말
        </label>
        <textarea
          id="talk"
          rows={1}
          value={text}
          maxLength={LIMITS.message}
          placeholder={`${persona.name}에게 할 말`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // 한글을 조합하는 중의 Enter 는 보내기가 아니다
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(text);
            }
          }}
        />
        <Button type="submit" disabled={job?.running || !text.trim()}>
          보내기
        </Button>
        <Dock persona={persona} />
      </form>
    </section>
  );
}

const Mark = ({ on, label, onClick, children }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" className="mark" aria-pressed={on} onClick={onClick}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {children}
    </svg>
    {label}
  </button>
);

/** 좁은 화면에서는 옆에 있던 서류가 대화 아래로 내려간다. 지금 할 수 있는 일을 입력칸 옆에 남겨 둔다. */
function Dock({ persona }: { persona: Persona }) {
  const job = useJob(`build:${persona.id}`);
  const left = exchangesLeft(persona);
  return (
    <div className="dock">
      {job ? (
        <JobNote job={job} retry={() => void store.build(persona.id)} dismiss={() => store.dismiss(`build:${persona.id}`)} />
      ) : persona.profile ? (
        <ButtonLink kind="line" className="small" href={href('profile', persona.id)}>
          프로필과 지참물 보기
        </ButtonLink>
      ) : left ? (
        <span className="hint">버릇을 정리하려면 {left}번 더</span>
      ) : (
        <Button kind="line" className="small" onClick={() => void store.build(persona.id)}>
          프로필과 지참물 만들기
        </Button>
      )}
      <Button kind="text" className="small" onClick={() => document.getElementById('tools')?.scrollIntoView({ block: 'start' })}>
        지시와 집계
      </Button>
    </div>
  );
}

/* ---------- 프로필 만들기 ---------- */

function Build({ persona }: { persona: Persona }) {
  const key = `build:${persona.id}`;
  const job = useJob(key);
  const left = exchangesLeft(persona);
  const added = sinceProfile(persona);
  const { profile } = persona;
  return (
    <Paper tint="a">
      <h2>버릇 정리하기</h2>
      {profile ? (
        <p>{added ? `프로필을 만든 뒤로 ${added}번 더 이야기했습니다. 다시 정리하면 반영됩니다. 직접 고친 항목은 그대로 둡니다.` : '지금까지의 대화가 프로필에 반영되어 있습니다.'}</p>
      ) : (
        <p>{left ? `${left}번만 더 이야기하면 정리할 수 있습니다. 쓰던 대화를 붙여 넣어도 됩니다.` : '정리할 만큼 이야기했습니다. 많이 할수록 더 이상해집니다.'}</p>
      )}
      {job?.running || job?.problem ? (
        <JobNote job={job} retry={() => void store.build(persona.id)} dismiss={() => store.dismiss(key)} />
      ) : (
        <Button disabled={left > 0} onClick={() => void store.build(persona.id)}>
          {profile ? '프로필 다시 만들기' : '프로필과 지참물 만들기'}
        </Button>
      )}
      {profile && !job?.running && (
        <ButtonLink kind="line" href={href('profile', persona.id)}>
          프로필과 지참물 보기
        </ButtonLink>
      )}
    </Paper>
  );
}

/* ---------- 버릇 집계 ---------- */

function Habits({ persona }: { persona: Persona }) {
  const lines = useMemo(() => personaLines(persona), [persona]);
  const found = useMemo(() => PersonaFingerprintEngine.analyze(lines), [lines]);
  const ai = found.signals.filter((s) => !s.id.startsWith('level:')).slice(0, 5);
  const user = found.userSignals.filter((s) => !s.id.startsWith('level:')).slice(0, 2);
  return (
    <Paper>
      <h2>버릇 집계표</h2>
      {ai.length ? <SignalList signals={ai} /> : <p>아직 두드러진 버릇이 없습니다. 같은 말버릇이 두 번 넘게 나오면 여기에 적힙니다.</p>}
      {user.length > 0 && (
        <>
          <p className="hint">당신이 자주 하는 말</p>
          <SignalList signals={user} />
        </>
      )}
      {found.topics.length > 0 && (
        <p>
          <span className="hint">자주 나온 이야기 </span>
          {found.topics
            .slice(0, 4)
            .map((t) => `${t.word} ${t.count}번`)
            .join(', ')}
        </p>
      )}
    </Paper>
  );
}

const SignalList = ({ signals }: { signals: Signal[] }) => (
  <ul className="habits">
    {signals.map((s) => {
      const average = s.id === 'short' || s.id === 'long';
      return (
        <li key={s.id}>
          {s.label}
          <span>{average ? `평균 ${s.count}자` : `${s.total}문장에서 ${s.count}번`}</span>
          {!average && (
            <div className="gauge">
              <i style={{ width: `${Math.min(100, (s.count / s.total) * 100)}%` }} />
            </div>
          )}
        </li>
      );
    })}
  </ul>
);

/* ---------- 지시 ---------- */

function Directives({ persona }: { persona: Persona }) {
  const [text, setText] = useDraft(`order-${persona.id}`);
  const rest = ORDERS.filter((o) => !persona.directives.some((d) => d.text === o)).slice(0, 4);
  return (
    <Paper>
      <h2>지시 사항</h2>
      {persona.directives.length > 0 && (
        <ul className="lines">
          {persona.directives.map((d) => (
            <li key={d.id}>
              {d.text}
              <Button kind="text" className="small" aria-label={`‘${d.text}’ 지시 지우기`} onClick={() => store.undirect(persona.id, d.id)}>
                지우기
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          store.direct(persona.id, text);
          setText('');
        }}
      >
        <label className="hidden" htmlFor="order">
          새 지시
        </label>
        <input id="order" value={text} maxLength={LIMITS.directive} placeholder="예: 사과부터 하고 말해" onChange={(e) => setText(e.target.value)} />
        <Button type="submit" kind="line" disabled={!text.trim()}>
          남기기
        </Button>
      </form>
      <div className="starters">
        {rest.map((o) => (
          <button key={o} type="button" className="chip" onClick={() => store.direct(persona.id, o)}>
            {o}
          </button>
        ))}
      </div>
    </Paper>
  );
}

/* ---------- 쓰던 대화 붙여 넣기 ---------- */

function Materials({ persona }: { persona: Persona }) {
  const [raw, setRaw] = useDraft(`material-${persona.id}`);
  const [open] = useState(raw !== '');
  const [chosen, setChosen] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const talk = useMemo(() => parseTalk(raw), [raw]);
  const ai = chosen && talk.speakers.includes(chosen) ? chosen : talk.aiSpeaker;
  const enough = talk.speakers.length >= 2 && ai;
  return (
    <Paper>
      <h2>쓰던 대화 가져오기</h2>
      {persona.materials.length > 0 && (
        <ul className="lines">
          {persona.materials.map((m) => (
            <li key={m.id}>
              <span>
                {m.title} <span className="hint">({m.lines.length}줄)</span>
              </span>
              <Confirm question="이 자료를 지울까요?" yes="지우기" onYes={() => store.removeMaterial(persona.id, m.id)}>
                지우기
              </Confirm>
            </li>
          ))}
        </ul>
      )}
      <details open={open}>
        <summary>대화 붙여 넣기</summary>
        <div className="stack">
          <label className="field">
            직접 복사한 대화
            <textarea rows={6} value={raw} maxLength={LIMITS.material} placeholder={'나: 오늘 뭐 먹지\nAI: 어제 먹은 거 말고요'} onChange={(e) => setRaw(e.target.value)} />
            <small>카카오톡 내보내기, ‘이름: 내용’ 모양, ChatGPT 화면 복사를 알아봅니다. 다른 서비스의 계정에는 접속하지 않습니다.</small>
          </label>
          {raw.trim() && !enough && <p role="status">말한 사람이 둘 이상 보이지 않습니다. ‘나:’, ‘AI:’처럼 이름을 붙이거나 빈 줄로 나눠 주세요.</p>}
          {enough && (
            <>
              <label className="field">
                이 가운데 AI는
                <select value={ai} onChange={(e) => setChosen(e.target.value)}>
                  {talk.speakers.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <div className="preview" tabIndex={0} role="group" aria-label="미리 보기">
                {toLines(talk, ai)
                  .slice(0, 8)
                  .map((l, i) => (
                    <p key={i}>
                      <b>{l.role === 'ai' ? 'AI' : '나'}</b> {l.text}
                    </p>
                  ))}
                {talk.turns.length > 8 && <p>… 모두 {talk.turns.length}줄</p>}
              </div>
              <label className="check">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                <span>내가 써도 되는 대화이고, 이 AI의 버릇을 정리하는 데 쓰는 것에 동의합니다. 다른 사람의 이름은 지웠습니다. (전화번호와 이메일은 자동으로 가립니다)</span>
              </label>
              <Button
                disabled={!agreed}
                onClick={() => {
                  store.addMaterial(persona.id, `붙여 넣은 대화 ${persona.materials.length + 1}`, toLines(talk, ai));
                  setRaw('');
                  setAgreed(false);
                }}
              >
                자료로 등록
              </Button>
            </>
          )}
        </div>
      </details>
    </Paper>
  );
}
