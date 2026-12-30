import { useEffect, useRef, useState } from 'react';

/** 다음 것을 내놓기 전에 읽을 시간. 더 빨리 읽는 사람은 넘기면 된다. */
export const readingTime = (text: string) => Math.min(8000, 1000 + text.length * 55);

export interface Playback {
  /** 지금까지 내놓은 개수 */
  shown: number;
  waiting: boolean;
  next: () => void;
  all: () => void;
  restart: () => void;
}

/**
 * 대결은 읽는 속도보다 빨리 도착하기도 한다. 도착한 것을 하나씩 내놓는다.
 * times 는 도착한 것마다 읽는 데 걸리는 시간이다.
 */
export function usePlayback(times: readonly number[], fromStart: boolean): Playback {
  const total = times.length;
  const [shown, setShown] = useState(fromStart ? 0 : total);
  const since = useRef(0);
  const last = times[shown - 1] ?? 0;

  useEffect(() => {
    since.current = Date.now();
  }, [shown]);
  useEffect(() => {
    if (shown >= total) return;
    const timer = setTimeout(() => setShown((n) => n + 1), Math.max(shown ? 0 : 250, since.current + last - Date.now()));
    return () => clearTimeout(timer);
  }, [shown, total, last]);

  return {
    shown,
    waiting: shown < total,
    next: () => setShown((n) => Math.min(total, n + 1)),
    all: () => setShown(total),
    restart: () => setShown(0),
  };
}
