import { SIGNATURE_LIMITS } from '../../core/PersonaService';
import type { FighterCard, Signature } from '../../core/types';
import { Cell, Editable, Grid, Hand, Origin, Paper, Stamp } from './parts';

type Field = keyof typeof SIGNATURE_LIMITS;

/** 반려된 지참물과 사유. 왜 이것인지 더 분명해지고, 읽는 재미도 있다. */
export const Rejected = ({ items }: { items: Signature['rejected'] }) =>
  items.length > 0 && (
    <ul className="rejected">
      {items.map((r) => (
        <li key={r.name}>
          <s>{r.name}</s> <span>{r.why}</span>
        </li>
      ))}
    </ul>
  );

/** 지참물 신고서 전체 */
export function SignatureForm({ card, onEdit, children }: { card: Pick<FighterCard, 'id' | 'name' | 'signature' | 'profile'>; onEdit?: ((field: Field, value: string) => void) | undefined; children?: React.ReactNode }) {
  const { signature: s, profile, id } = card;
  const root = profile.traits.find((t) => t.id === s.anchorTraitId);
  const text = (field: Field, label: string) => <Editable value={s[field]} label={label} max={SIGNATURE_LIMITS[field]} multiline={SIGNATURE_LIMITS[field] > 100} onSave={onEdit && ((v) => onEdit(field, v))} />;
  return (
    <Paper no="3" title="지참물신고서" tint="a" className="signature">
      <Stamp className="on-form">접수</Stamp>
      <Grid>
        <Cell label="지참물 이름" tall>
          <h2 className="item-name">
            <Hand id={id}>{text('name', '지참물 이름')}</Hand>
          </h2>
          <p className="item-tagline">{text('tagline', '한 줄 소개')}</p>
        </Cell>
        <Cell label="들고 나온 이유" tall>
          <div className="item-reason">{text('reason', '들고 나온 이유')}</div>
          {root && <p className="hint">뿌리가 된 버릇: {root.label}</p>}
        </Cell>
        <Cell label="종류" span={4}>
          {text('kind', '종류')}
        </Cell>
        <Cell label="신고인" span={8}>
          {card.name} <Origin mode={s.provenance.mode} /> {s.edited && <span className="lock">직접 고침</span>}
        </Cell>
        <Cell label="설명">{text('description', '설명')}</Cell>
        <Cell label="생김새">{text('appearance', '생김새')}</Cell>
        <Cell label="쓰는 방법">{text('usage', '쓰는 방법')}</Cell>
        <Cell label="비슷한 AI와 다른 점">{text('distinction', '비슷한 AI와 다른 점')}</Cell>
        {s.rejected.length > 0 && (
          <Cell label="접수대에서 반려된 것">
            <Rejected items={s.rejected} />
          </Cell>
        )}
      </Grid>
      {children}
    </Paper>
  );
}
