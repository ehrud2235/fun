import { useEffect, useRef } from 'react';
import { ButtonLink, Origin } from './components/parts';
import { exhibitionById } from '../core/exhibition';
import { ResultService } from '../core/ResultService';
import { Battle } from './pages/Battle';
import { CardIntake } from './pages/Card';
import { Lobby } from './pages/Lobby';
import { Match } from './pages/Match';
import { NewPersona } from './pages/NewPersona';
import { Profile } from './pages/Profile';
import { Records } from './pages/Records';
import { Result } from './pages/Result';
import { Training } from './pages/Training';
import { platform } from './platform';
import { href, useRoute, type Page } from './router';
import { store, useStore } from './store';

const NAV: [Page, string][] = [
  ['lobby', '로비'],
  ['match', '대결 준비'],
  ['records', '기록'],
];

function Mode() {
  const { status, statusProblem } = useStore();
  if (statusProblem) {
    return (
      <span className="row">
        <span role="alert">{statusProblem}</span>
        <button type="button" className="button line small" onClick={() => void store.checkStatus()}>
          다시 연결
        </button>
      </span>
    );
  }
  return status && <Origin mode={status.mode} />;
}

export function App() {
  const route = useRoute();
  const { ready, persistent, status } = useStore();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [route.page, route.id]);

  const persona = store.persona(route.id);
  const battle = store.battle(route.id);
  const missing = (
    <div className="head">
      <h1>접수된 서류가 없습니다</h1>
      <p>지워졌거나 다른 브라우저에 있는 기록입니다.</p>
      <p>
        <ButtonLink href={href('lobby')}>로비로</ButtonLink>
      </p>
    </div>
  );
  const screen = () => {
    switch (route.page) {
      case 'new':
        return <NewPersona />;
      case 'train':
        return persona?.origin === 'mine' ? <Training key={persona.id} persona={persona} /> : missing;
      case 'profile':
        return persona ? <Profile key={persona.id} persona={persona} /> : missing;
      case 'match':
        return <Match key={route.id} id={route.id} />;
      case 'battle':
        return battle ? <Battle key={battle.id} record={battle} fromStart={exhibitionById(battle.id) !== undefined} /> : missing;
      case 'result':
        if (!battle) return missing;
        return ResultService.complete(battle) ? <Result key={battle.id} record={battle} /> : <Battle key={battle.id} record={battle} fromStart={false} />;
      case 'records':
        return <Records />;
      case 'card':
        return <CardIntake key={route.id} code={route.id} />;
      default:
        return <Lobby />;
    }
  };

  return (
    <div className="shell">
      <div className="flap" aria-hidden="true" />
      <header className="top">
        <a className="brand" href={href('lobby')}>
          <strong>PERSONA CLASH</strong>
          <span>대회 사무국</span>
        </a>
        <nav aria-label="주요 화면">
          {NAV.map(([page, label]) => (
            <a key={page} href={href(page)} {...(route.page === page ? { 'aria-current': 'page' as const } : {})}>
              {label}
            </a>
          ))}
        </nav>
        <Mode />
      </header>
      <main ref={main} tabIndex={-1}>
        {!persistent && <p className="notice">이 브라우저에서는 저장이 막혀 있습니다. 창을 닫으면 AI와 기록이 사라집니다.</p>}
        {status?.mode === 'mock' && ['new', 'train', 'profile', 'match'].includes(route.page) && (
          <p className="notice">
            <Origin mode="mock" long /> {platform.mockHint}
          </p>
        )}
        {status?.provider === 'claude-page' && ['new', 'match'].includes(route.page) && (
          <p className="notice">
            <Origin mode="live" /> 지금 로그인한 Claude 계정으로 AI를 부르고, 사용량도 그 계정에서 나갑니다. 처음 부를 때 써도 되는지 한 번 묻습니다.
          </p>
        )}
        {ready && screen()}
      </main>
    </div>
  );
}
