import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { editCatchphrases, editField, editSignature, editTrait, personaLines, SIGNATURE_LIMITS, toCard } from '../../core/PersonaService';
import { cardFields, encodeCard, pickCard, sceneText, type CardField, type Scene } from '../../core/share';
import { josa } from '../../core/text';
import { LIMITS, type Persona } from '../../core/types';
import { drawScene, toBlob } from '../picture';
import { platform, useSaveFile } from '../platform';
import { href } from '../router';
import { store } from '../store';
import { Button, Editable, Paper } from './parts';

interface TryProps {
  run: () => Promise<void>;
  children: string;
  done: string;
  failed: string;
  onFail?: (() => void) | undefined;
  kind?: 'solid' | 'line' | undefined;
}

/** 브라우저가 막을 수 있는 일을 해 보고, 되었는지 단추 이름으로 알린다. 막히면 onFail 로 다른 길을 연다. */
function TryButton({ run, children, done, failed, onFail, kind = 'line' }: TryProps) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2500);
    return () => clearTimeout(timer);
  }, [state]);
  const note = { idle: '', done, failed }[state];
  return (
    <>
      <Button
        kind={kind}
        onClick={() =>
          run().then(
            () => setState('done'),
            () => {
              setState('failed');
              onFail?.();
            },
          )
        }
      >
        {note || children}
      </Button>
      <span className="hidden" role="status">
        {note}
      </span>
    </>
  );
}

export const CopyButton = ({ copy, ...rest }: { copy: () => Promise<void> } & Pick<TryProps, 'children' | 'onFail' | 'kind'>) => (
  <TryButton run={copy} done="복사했습니다" failed="복사가 막혀 있습니다" {...rest} />
);

/** 파일로 저장할 수 없는 곳에서는 나오지 않는다 */
export function SaveButton({ filename, data, ...rest }: { filename: string; data: () => Blob } & Pick<TryProps, 'children' | 'onFail' | 'kind'>) {
  const save = useSaveFile();
  return save && <TryButton run={() => save(filename, data())} done="저장했습니다" failed="저장되지 않았습니다" {...rest} />;
}

const copyText = (text: string) => navigator.clipboard.writeText(text);

/** 장면 하나를 그림과 글로 내보내는 창 */
export function SceneDialog({ scene, onClose }: { scene: Scene; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [showText, setShowText] = useState(false);
  const text = useMemo(() => sceneText(scene), [scene]);
  const heading = useId();
  const canSave = useSaveFile() !== null;
  const [refused, setRefused] = useState(false);

  useEffect(() => {
    const box = dialog.current!;
    if (!box.open) box.showModal();
    let alive = true;
    drawScene(scene).then(
      async (canvas) => {
        const blob = await toBlob(canvas);
        if (alive) setPicture({ blob, url: canvas.toDataURL('image/png') });
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [scene]);

  const file = picture && new File([picture.blob], 'persona-clash.png', { type: 'image/png' });
  const canSend = platform.canSend && file !== null && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  return (
    <dialog ref={dialog} className="scene-dialog" aria-labelledby={heading} onClose={onClose}>
      <div className="stack">
        <h2 id={heading} className="section-title">
          장면 내보내기
        </h2>
        {picture ? <img src={picture.url} alt={text} /> : <p className="scene-wait">{failed ? '이 브라우저에서는 그림을 만들지 못했습니다. 글로 복사할 수 있습니다.' : '그림을 만드는 중입니다.'}</p>}
        {picture && (!canSave || refused) && <p className="hint">그림을 길게 누르거나 오른쪽 단추로 눌러 저장할 수도 있습니다.</p>}
        {showText && <textarea readOnly rows={6} value={text} aria-label="장면 글" onFocus={(e) => e.target.select()} />}
        <div className="row">
          {picture && (
            <SaveButton kind="solid" filename="persona-clash.png" data={() => picture.blob} onFail={() => setRefused(true)}>
              그림 저장
            </SaveButton>
          )}
          {canSend && (
            <Button kind="line" onClick={() => void navigator.share({ files: [file] }).catch(() => {})}>
              보내기
            </Button>
          )}
          {picture && 'ClipboardItem' in window && <CopyButton copy={() => navigator.clipboard.write([new ClipboardItem({ 'image/png': picture.blob })])}>그림 복사</CopyButton>}
          <CopyButton copy={() => copyText(text)} onFail={() => setShowText(true)}>
            글 복사
          </CopyButton>
          <Button kind="line" onClick={() => dialog.current?.close()}>
            닫기
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/** 항목마다 고치는 방법. 공유하기 전에 문제가 된 글을 그 자리에서 고친다. */
function editorOf(persona: Persona, key: string): { max: number; save: (value: string) => void } | null {
  const [group, id = ''] = key.split(':');
  const change = (patch: Partial<Persona>) => store.update(persona.id, () => patch);
  const { profile, signature } = persona;
  if (!profile || !signature) return null;
  switch (group) {
    case 'name':
      return { max: LIMITS.name, save: (name) => change({ name }) };
    case 'intro':
      return { max: LIMITS.intro, save: (intro) => change({ intro }) };
    case 'headline':
    case 'speechGuide':
    case 'obsession':
    case 'rivalry':
    case 'relationship':
      return { max: 200, save: (v) => change({ profile: editField(profile, group, v) }) };
    case 'catchphrases':
      return { max: 200, save: (v) => change({ profile: editCatchphrases(profile, v.split('/')) }) };
    case 'trait': {
      const trait = profile.traits.find((t) => t.id === id);
      if (!trait) return null;
      return {
        max: 240,
        save: (v) => {
          const [label = '', ...rest] = v.split('. ');
          change({ profile: editTrait(profile, id, { label, behavior: rest.join('. ') || trait.behavior }) });
        },
      };
    }
    case 'item':
      return id in SIGNATURE_LIMITS ? { max: SIGNATURE_LIMITS[id as keyof typeof SIGNATURE_LIMITS], save: (v) => change({ signature: editSignature(signature, id as keyof typeof SIGNATURE_LIMITS, v) }) } : null;
    default:
      return null;
  }
}

/** 카드 만들기. 들어가는 글을 모두 보여 주고, 사용자가 고른 것만 담는다. */
export function CardShare({ persona, onClose }: { persona: Persona; onClose: () => void }) {
  const card = toCard(persona)!;
  const talk = useMemo(() => personaLines(persona), [persona]);
  const fields = cardFields(card, talk);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [made, setMade] = useState<{ code: string; from: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // 새 브라우저의 scrollIntoView 는 Promise 를 돌려준다. 그대로 돌려주면 React 가 정리 함수로 알고 부른다.
    box.current?.scrollIntoView({ block: 'start' });
  }, []);

  // 내용이 바뀌면 전에 만든 코드는 버린다
  const version = JSON.stringify([card, [...excluded].sort()]);
  const code = made?.from === version ? made.code : null;
  const blocked = fields.filter((f) => f.problem && !excluded.has(f.key));
  const link = code && platform.canLink ? `${location.origin}${location.pathname}${href('card', code)}` : null;
  const toggle = (key: string) => {
    const next = new Set(excluded);
    if (!next.delete(key)) next.add(key);
    setExcluded(next);
  };

  return (
    <div ref={box} className="share-box">
      <Paper title="선수 카드 보내기" className="share">
        <div className="stack">
          <p>
            <b>아래에 적힌 것만 카드에 들어갑니다.</b> 훈련실에서 나눈 대화, 붙여 넣은 글, 지시는 들어가지 않습니다.
          </p>
          {[
            { title: '골라서 넣는 것', hint: '빼고 싶은 칸은 체크를 푸세요.', list: fields.filter((f) => !f.required) },
            { title: '늘 들어가는 것', hint: '대결하려면 꼭 필요한 칸입니다. 마음에 안 드는 말은 위 서류에서 고칠 수 있습니다.', list: fields.filter((f) => f.required) },
          ].map(
            ({ title, hint, list }) =>
              list.length > 0 && (
                <div key={title}>
                  <h3 className="section-title">{title}</h3>
                  <p className="hint">{hint}</p>
                  <ul className="card-fields">
                    {list.map((f) => (
                      <Field key={f.key} field={f} on={!excluded.has(f.key)} toggle={() => toggle(f.key)} editor={f.problem && !excluded.has(f.key) ? editorOf(persona, f.key) : null} />
                    ))}
                  </ul>
                </div>
              ),
          )}
          {blocked.length > 0 && (
            <p className="problem" role="alert">
              빨간 표시가 있는 칸 {blocked.length}개를 고치거나 빼야 카드를 만들 수 있습니다.
            </p>
          )}
          {code ? (
            <div className="stack">
              <label className="field">
                카드 코드
                <textarea readOnly rows={4} value={code} onFocus={(e) => e.target.select()} />
                <small>친구가 로비의 ‘받은 카드 등록’에 붙여 넣으면 {josa(persona.name, '과/와')} 붙을 수 있습니다.</small>
              </label>
              <div className="row">
                <CopyButton kind="solid" copy={() => copyText(code)}>
                  코드 복사
                </CopyButton>
                {link && <CopyButton copy={() => copyText(link)}>링크 복사</CopyButton>}
                <Button kind="line" onClick={onClose}>
                  닫기
                </Button>
              </div>
            </div>
          ) : (
            <div className="row">
              <Button disabled={blocked.length > 0} onClick={() => void encodeCard(pickCard(card, excluded)).then((made) => setMade({ code: made, from: version }))}>
                이 내용으로 카드 만들기
              </Button>
              <Button kind="line" onClick={onClose}>
                그만두기
              </Button>
            </div>
          )}
        </div>
      </Paper>
    </div>
  );
}

function Field({ field, on, toggle, editor }: { field: CardField; on: boolean; toggle: () => void; editor: ReturnType<typeof editorOf> }) {
  const id = useId();
  return (
    <li className={`${field.required ? 'fixed' : ''} ${field.problem && on ? 'bad' : ''}`}>
      {!field.required && <input id={id} type="checkbox" checked={on} onChange={toggle} />}
      {field.required ? <span className="hint">{field.label}</span> : <label htmlFor={id}>{field.label}</label>}
      <div>
        {editor ? <Editable value={field.text} label={field.label} max={editor.max} multiline onSave={editor.save} /> : <p className={on ? '' : 'off'}>{field.text}</p>}
        {field.problem && on && <p className="why">{field.problem}</p>}
      </div>
    </li>
  );
}
