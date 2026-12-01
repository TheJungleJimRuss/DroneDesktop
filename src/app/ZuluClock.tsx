import { formatZulu, useMinuteClock } from './zulu';
import styles from './ZuluClock.module.css';

/** UTC time, flipping on the minute: beside the Day / Night button, or in the top bar at desktop width. */
export function ZuluClock({ class: extra = '' }: { class?: string }) {
  const time = useMinuteClock();
  const zulu = formatZulu(time);
  return (
    <time class={`${styles.zulu} ${extra}`} dateTime={time.toISOString()} aria-label={`Zulu time ${zulu.slice(0, -1)}`}>
      {zulu}
    </time>
  );
}
