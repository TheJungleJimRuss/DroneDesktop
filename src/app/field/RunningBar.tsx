import { useLayoutEffect, useState } from 'preact/hooks';
import type { FlightView } from '../../logbook';
import { hrefFor } from '../router';
import { StopSheet } from './StopSheet';
import { formatTimer, useElapsed } from './use-field';
import styles from './Field.module.css';

/** The Wine bar above the tab bar on every tab but Fly while a flight runs: the timer and Stop. */
export function RunningBar({ flight }: { flight: FlightView }) {
  const seconds = useElapsed(flight.startedAt);
  const [stopping, setStopping] = useState(false);
  // pages leave room for the bar so nothing hides behind it
  // before paint: from 640px the band sits above the page, which would otherwise jump down a frame late
  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--running-bar-space', '72px');
    return () => document.documentElement.style.removeProperty('--running-bar-space');
  }, []);
  return (
    <>
      <div class={styles.bar} role="region" aria-label="Running flight">
        <a class={styles.barLink} href={hrefFor('fly')}>
          <span class={styles.barTimer}>{formatTimer(seconds)}</span>
          <span class={styles.barWhat}>
            Pack {flight.pack.number} · {flight.aircraft.name}
          </span>
        </a>
        <button type="button" class={styles.barStop} onClick={() => setStopping(true)}>
          Stop
        </button>
      </div>
      {stopping && <StopSheet flight={flight} onClose={() => setStopping(false)} />}
    </>
  );
}
