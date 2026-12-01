import { useState } from 'preact/hooks';
import type { SessionView, WeatherPicks } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { Sheet } from './Sheet';
import { WeatherList, WeatherPicker, atLocalTime, hasPicks, localHHMM } from './weather';
import styles from './Field.module.css';

/**
 * Fly's Part 107 details and weather for the running session. "Weather not recorded" offers adding a check
 * until the session ends; "Weather changed" adds a later, timed one.
 */
export function SessionWeather({ session }: { session: SessionView }) {
  const logbook = useLogbook();
  const [open, setOpen] = useState(false);
  const [picks, setPicks] = useState<WeatherPicks>({});
  const [time, setTime] = useState('');
  const [problem, setProblem] = useState('');
  const none = session.weather.length === 0;

  const show = () => {
    setPicks({});
    setTime(localHHMM(logbook.clock.now()));
    setProblem('');
    setOpen(true);
  };
  const save = () => {
    setProblem('');
    logbook
      .addWeatherCheck(picks, atLocalTime(logbook.clock.now(), time))
      .then(() => setOpen(false))
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };

  return (
    <section aria-label="Session details" class={styles.sessionInfo}>
      {session.mode === 'part107' && (
        <>
          {session.authorization && <p class={styles.detailLine}>Authorization: {session.authorization}</p>}
          {session.purpose && <p class={styles.detailLine}>Purpose: {session.purpose}</p>}
        </>
      )}
      <h2 class={styles.heading}>Weather</h2>
      {none ? <p class={styles.note}>Weather not recorded</p> : <WeatherList checks={session.weather} />}
      <div class={styles.actions}>
        <button type="button" class={styles.secondary} onClick={show}>
          {none ? 'Add weather' : 'Weather changed'}
        </button>
      </div>
      {open && (
        <Sheet title={none ? 'Add weather' : 'Weather changed'} onClose={() => setOpen(false)}>
          <WeatherPicker picks={picks} onChange={setPicks} time={time} onTime={setTime} />
          <p class={styles.problem} role="alert">
            {problem}
          </p>
          <div class={styles.actions}>
            <button type="button" class={styles.primary} disabled={!hasPicks(picks) || !time} onClick={save}>
              Save weather
            </button>
            <button type="button" class={styles.secondary} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
