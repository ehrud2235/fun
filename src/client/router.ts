import { useSyncExternalStore } from 'react';

export const PAGES = ['lobby', 'new', 'train', 'profile', 'match', 'battle', 'result', 'records', 'card'] as const;
export type Page = (typeof PAGES)[number];
export interface Route {
  page: Page;
  id: string;
}

/** '#train-p1x2' → { page: 'train', id: 'p1x2' } */
export function parseRoute(hash: string): Route {
  const [page = '', ...rest] = hash.replace(/^#/, '').split('-');
  return (PAGES as readonly string[]).includes(page) ? { page: page as Page, id: rest.join('-') } : { page: 'lobby', id: '' };
}

export const href = (page: Page, id = '') => `#${page}${id ? `-${id}` : ''}`;
export const go = (page: Page, id = '') => {
  location.hash = href(page, id);
};

const subscribe = (notify: () => void) => {
  addEventListener('hashchange', notify);
  return () => removeEventListener('hashchange', notify);
};
export const useRoute = (): Route => parseRoute(useSyncExternalStore(subscribe, () => location.hash));
