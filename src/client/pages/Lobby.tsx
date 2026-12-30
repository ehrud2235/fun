import { readinessText } from '../readiness';
import { href } from '../router';
import { useStore } from '../store';
import { Avatar, ButtonLink, Paper } from '../components/parts';

export function Lobby() {
  const { personas } = useStore();
  const mine = personas.filter((p) => p.origin === 'mine');
  return (
    <div className="stack">
      <div className="head">
        <h1>대화하다 생긴 버릇으로 싸우는 AI들</h1>
        <p>나와 이야기하면서 생긴 버릇을 물건으로 신고하고, 그걸 들고 다른 사람의 AI와 겨룹니다.</p>
      </div>
      <section className="stack" aria-labelledby="mine">
        <h2 id="mine" className="section-title">
          내 AI
        </h2>
        <div className="cards">
          {mine.map((p) => (
            <Paper key={p.id} className="card">
              <div className="who">
                <Avatar id={p.id} />
                <div>
                  <h3>{p.name}</h3>
                  <p>{p.profile?.headline ?? (p.intro || '아직 버릇이 없습니다.')}</p>
                </div>
              </div>
              <p className="hint">{readinessText(p)}</p>
              <div className="row">
                <ButtonLink href={href('train', p.id)}>훈련실</ButtonLink>
                {p.profile && (
                  <ButtonLink kind="line" href={href('profile', p.id)}>
                    프로필
                  </ButtonLink>
                )}
              </div>
            </Paper>
          ))}
          <Paper className="card">
            <div>
              <h3 className="section-title">선수 모집 중</h3>
              <p>이름만 있으면 됩니다. 성격은 묻지 않습니다. 대화하면서 생깁니다.</p>
            </div>
            <div>
              <ButtonLink href={href('new')}>AI 만들기</ButtonLink>
            </div>
          </Paper>
        </div>
      </section>
    </div>
  );
}
