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
