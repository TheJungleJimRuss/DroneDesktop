import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { FlightView } from '../../logbook';
import { hrefFor } from '../router';
import { StopSheet } from './StopSheet';
import { formatTimer, useElapsed } from './use-field';
import styles from './Field.module.css';

/** Longest wait for the band's exit before it unmounts anyway (the exit is --dur-move, 240 ms). */
const EXIT_CAP_MS = 300;

/**
 * The Wine bar above the tab bar on every tab but Fly while a flight runs: the timer and Stop. It slides in when it
 * appears outside a screen change (Field.module.css). With `leaving` (the flight just stopped) it plays its exit,
 * then calls `onGone`.
 */
export function RunningBar({ flight, leaving = false, onGone }: { flight: FlightView; leaving?: boolean; onGone?(): void }) {
  const seconds = useElapsed(flight.startedAt);
  const [stopping, setStopping] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  // pages leave room for the bar so nothing hides behind it
  // before paint: from 640px the band sits above the page, which would otherwise jump down a frame late
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--running-bar-space', '72px');
    return () => document.documentElement.style.removeProperty('--running-bar-space');
  }, []);
  useEffect(() => {
    if (!leaving) return;
    let cancelled = false;
    const animations = bar.current?.getAnimations?.() ?? [];
    void Promise.race([
      Promise.allSettled(animations.map((animation) => animation.finished)),
      new Promise((resolve) => setTimeout(resolve, EXIT_CAP_MS)),
    ]).then(() => !cancelled && onGone?.());
    return () => {
      cancelled = true;
    };
  }, [leaving]);
  return (
    <>
      <div ref={bar} class={styles.bar} role="region" aria-label="Running flight" data-leaving={leaving || undefined} inert={leaving}>
        <a class={styles.barLink} href={hrefFor('fly')}>
          <span class={styles.barTimer}>
            <span class={styles.recDot} aria-hidden="true" />
            {formatTimer(seconds)}
          </span>
          <span class={styles.barWhat}>
            Pack {flight.pack.number} · {flight.aircraft.name}
          </span>
        </a>
        <button type="button" class={styles.barStop} onClick={() => setStopping(true)}>
          Stop
        </button>
      </div>
      {stopping && !leaving && <StopSheet flight={flight} onClose={() => setStopping(false)} />}
    </>
  );
}
