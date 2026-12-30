import { useState } from 'react';

const read = (key: string) => {
  try {
    return sessionStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};

/** 쓰다 만 글을 새로고침해도 남긴다 */
export function useDraft(key: string): [string, (value: string) => void] {
  const [value, setValue] = useState(() => read(key));
  return [
    value,
    (next) => {
      setValue(next);
      try {
        if (next) sessionStorage.setItem(key, next);
        else sessionStorage.removeItem(key);
      } catch {
        // 저장이 막힌 브라우저에서는 화면에만 남는다
      }
    },
  ];
}

/** AI 를 지우면 그 AI 앞에서 쓰다 만 글도 지운다 */
export function forgetDrafts(personaId: string) {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.endsWith(`-${personaId}`)) sessionStorage.removeItem(key);
  } catch {
    // 저장이 막힌 브라우저에는 지울 글도 없다
  }
}
