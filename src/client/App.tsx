import { useEffect, useRef } from 'react';
import { ButtonLink, Origin } from './components/parts';
import { Lobby } from './pages/Lobby';
import { NewPersona } from './pages/NewPersona';
import { Profile } from './pages/Profile';
import { Training } from './pages/Training';
import { href, useRoute, type Page } from './router';
import { store, useStore } from './store';

const NAV: [Page, string][] = [['lobby', '로비']];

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
  const { ready, persistent, status, personas } = useStore();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scrollTo(0, 0);
    main.current?.focus();
  }, [route.page, route.id]);

  const persona = personas.find((p) => p.id === route.id);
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
        return persona ? <Training key={persona.id} persona={persona} /> : missing;
      case 'profile':
        return persona ? <Profile key={persona.id} persona={persona} /> : missing;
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
        {status?.mode === 'mock' && route.page !== 'lobby' && (
          <p className="notice">
            <Origin mode="mock" long />
          </p>
        )}
        {ready && screen()}
      </main>
    </div>
  );
}
