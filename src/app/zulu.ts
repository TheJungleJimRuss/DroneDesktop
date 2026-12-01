import { useEffect, useState } from 'preact/hooks';

/** UTC hours and minutes, aviation style: `14:32Z`. */
export function formatZulu(date: Date): string {
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}Z`;
}

/** Milliseconds until the next whole minute, so the clock flips on the minute. */
export function msToNextMinute(date: Date): number {
  return 60_000 - (date.getTime() % 60_000);
}

/** The current time, re-rendered at each minute boundary. */
export function useMinuteClock(now: () => Date = () => new Date()): Date {
  const [time, setTime] = useState(now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const current = now();
      setTime(current);
      timer = setTimeout(tick, msToNextMinute(current));
    };
    timer = setTimeout(tick, msToNextMinute(now()));
    return () => clearTimeout(timer);
  }, []);
  return time;
}
