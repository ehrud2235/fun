import { useEffect, useId, useMemo, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { ORIGIN_NOTE, type Origin as Source } from '../../core/types';
import { drawFace, handStyle } from '../look';
import type { Job } from '../store';

/** 관공서 서식 한 장 */
export function Paper({ no, title, tint, children, className = '', style, foot = true }: { no?: string; title?: string; tint?: 'a' | 'b' | undefined; children: ReactNode; className?: string; style?: CSSProperties; foot?: boolean }) {
  const id = useId();
  return (
    <section className={`paper ${tint ? `side-${tint}` : ''} ${className}`} style={style} {...(title ? { 'aria-labelledby': id } : {})}>
      {no && <p className="form-no">[별지 제{no}호 서식]</p>}
      {title && (
        <h2 id={id} className="form-title">
          {title}
        </h2>
      )}
      {children}
      {no && foot && <p className="form-foot">210mm×297mm [백상지 80g/㎡]</p>}
    </section>
  );
}

export const Grid = ({ children }: { children: ReactNode }) => <dl className="grid">{children}</dl>;

/** 서식의 칸 하나. hand 면 그 AI 의 손글씨로 채운다. */
export const Cell = ({ label, span = 12, hand, children, tall }: { label: string; span?: 3 | 4 | 6 | 8 | 9 | 12; hand?: boolean; children: ReactNode; tall?: boolean }) => (
  <div className={`cell span-${span} ${tall ? 'tall' : ''}`}>
    <dt>{label}</dt>
    <dd className={hand ? 'hand' : ''}>{children}</dd>
  </div>
);

export function Avatar({ id, size = 60 }: { id: string; size?: number }) {
  const face = useMemo(() => drawFace(id), [id]);
  return (
    <svg className="avatar" viewBox="0 0 90 120" width={size} height={(size * 4) / 3} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <g dangerouslySetInnerHTML={{ __html: face.body }} />
        <path className="skin" d={face.head} />
        <g dangerouslySetInnerHTML={{ __html: face.eyes + face.mouth + face.top }} />
      </g>
    </svg>
  );
}

export const Hand = ({ id, children, className = '', as: Tag = 'span' }: { id: string; children: ReactNode; className?: string; as?: 'span' | 'p' | 'div' | 'strong' }) => (
  <Tag className={`hand ${className}`} style={handStyle(id)}>
    {children}
  </Tag>
);

/** 주제. 닫는 따옴표와 조사 사이에서 줄이 바뀌지 않게 묶는다. */
export const Topic = ({ children }: { children: string }) =>
  children.split(/(\S*[’”][가-힣]\S*)/).map((part, i) =>
    i % 2 && part.length <= 10 ? (
      <span key={i} className="nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  );

export const Stamp = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <span className={`stamp ${className}`} aria-hidden="true">
    {children}
  </span>
);

const MODE_TEXT = { live: 'LIVE', mock: 'MOCK', handmade: '제작진 예시' } as const;

/** 누가 쓴 글인지 표시한다 */
export const Origin = ({ mode, long }: { mode: Source; long?: boolean }) => (
  <span className={`origin ${mode}`} title={ORIGIN_NOTE[mode]}>
    <b>{MODE_TEXT[mode]}</b>
    {long && <span> {ORIGIN_NOTE[mode]}</span>}
  </span>
);

export const Button = ({ kind = 'solid', className = '', ...props }: ComponentProps<'button'> & { kind?: 'solid' | 'line' | 'text' | 'red' }) => (
  <button type="button" className={`button ${kind} ${className}`} {...props} />
);

export const ButtonLink = ({ kind = 'solid', className = '', ...props }: ComponentProps<'a'> & { kind?: 'solid' | 'line' | 'text' }) => <a className={`button ${kind} ${className}`} {...props} />;

/** 오래 걸리는 일이 멈춘 것이 아님을 보여 준다. 읽어 주는 프로그램에는 들려주지 않는다. */
function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.floor((now - since) / 1000);
  return (
    seconds >= 4 && (
      <span className="hint" aria-hidden="true">
        {seconds}초째
      </span>
    )
  );
}

/** 돌고 있는 작업이나 실패한 이유 */
export function JobNote({ job, retry, retryLabel = '다시 시도', dismiss }: { job: Job | undefined; retry?: () => void; retryLabel?: string; dismiss?: () => void }) {
  if (job?.running) {
    return (
      <p className="job" role="status">
        <span className="dots" aria-hidden="true" />
        {job.step}
        {job.since && <Elapsed key={job.since} since={job.since} />}
        {job.stop && (
          <Button kind="text" onClick={job.stop}>
            멈추기
          </Button>
        )}
      </p>
    );
  }
  if (!job?.problem) return null;
  return (
    <div className="problem" role="alert">
      <p>{job.problem.message}</p>
      <div className="row">
        {retry && <Button onClick={retry}>{retryLabel}</Button>}
        {dismiss && (
          <Button kind="line" onClick={dismiss}>
            닫기
          </Button>
        )}
      </div>
    </div>
  );
}

/** 지우기처럼 되돌릴 수 없는 일은 한 번 더 묻는다 */
export function Confirm({ children, question, yes, onYes, kind = 'text' }: { children: ReactNode; question: string; yes: string; onYes: () => void; kind?: 'text' | 'line' }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button kind={kind} onClick={() => setAsking(true)}>
        {children}
      </Button>
    );
  }
  return (
    <span className="confirm" role="group" aria-label={question}>
      <span>{question}</span>
      <Button kind="red" autoFocus onClick={onYes}>
        {yes}
      </Button>
      <Button kind="line" onClick={() => setAsking(false)}>
        그만두기
      </Button>
    </span>
  );
}

/** 읽다가 바로 고치는 칸 */
export function Editable({ value, label, max, onSave, hand, multiline, locked, placeholder }: { value: string; label: string; max: number; onSave?: ((value: string) => void) | undefined; hand?: boolean; multiline?: boolean; locked?: boolean; placeholder?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const id = useId();
  if (draft === null) {
    return (
      <span className="editable">
        <span className={hand ? 'hand' : ''}>{value || placeholder}</span>
        {onSave && (
          <Button kind="text" className="small" aria-label={`${label} 고치기`} onClick={() => setDraft(value)}>
            고치기
          </Button>
        )}
        {locked && <span className="lock">직접 고침</span>}
      </span>
    );
  }
  const save = () => {
    if (draft.trim() && draft.trim() !== value) onSave?.(draft.trim());
    setDraft(null);
  };
  const shared = { id, value: draft, maxLength: max, autoFocus: true, onChange: (e: { target: { value: string } }) => setDraft(e.target.value) };
  return (
    <form
      className="editing"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="hidden" htmlFor={id}>
        {label}
      </label>
      {multiline ? <textarea rows={3} {...shared} /> : <input {...shared} />}
      <span className="row">
        <Button type="submit">저장</Button>
        <Button kind="line" onClick={() => setDraft(null)}>
          취소
        </Button>
      </span>
    </form>
  );
}
