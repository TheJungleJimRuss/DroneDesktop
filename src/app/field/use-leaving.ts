import { useCallback, useRef, useState } from 'preact/hooks';

/**
 * Keeps the last defined `value` around after it becomes undefined, so the element showing it can play an exit
 * before it unmounts (the running band when a flight stops, spec motion-polish §4). While it lingers, `leaving` is
 * true; call `gone()` once the exit has played. A new value cancels the exit.
 */
export function useLeaving<T>(value: T | undefined): { value: T | undefined; leaving: boolean; gone(): void } {
  const last = useRef(value);
  const current = useRef(value);
  current.current = value;
  if (value !== undefined) last.current = value;
  const [, rerender] = useState(0);
  const gone = useCallback(() => {
    if (current.current !== undefined || last.current === undefined) return;
    last.current = undefined;
    rerender((n) => n + 1);
  }, []);
  return { value: last.current, leaving: value === undefined && last.current !== undefined, gone };
}
