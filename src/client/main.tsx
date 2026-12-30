import './setup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { HttpEngine } from './HttpEngine';
import { SaveService } from './SaveService';
import { store } from './store';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void SaveService.open().then((save) => store.start(new HttpEngine(), save));
