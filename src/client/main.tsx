import './setup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { HttpEngine } from './HttpEngine';
import { SaveService } from './SaveService';
import { store } from './store';
import './styles.css';

declare const __ARTIFACT__: boolean;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// 웹 앱에는 프롬프트와 대결 엔진이 들어가지 않는다. 체험 페이지에서만 페이지 안의 엔진을 불러온다.
const engine = __ARTIFACT__ ? new (await import('./PageEngine')).PageEngine() : new HttpEngine();
await store.start(engine, await SaveService.open());
