import { filterIsOn } from '../../logbook';
import { useQuery } from '../use-query';
import { hrefFor } from '../router';
import { Screen } from '../screens/Screen';
import { FilterBar } from './FilterBar';
import { FilteredFlights } from './FilteredFlights';
import { flightFilter } from './filter-state';
import { airtime, dayLabel, flightsLabel, MODE_LABELS } from './format';
import styles from './Flights.module.css';

/** `#/flights`: sessions, newest first. */
export function SessionList() {
  const sessions = useQuery((l) => l.sessionList());
  const filtering = filterIsOn(flightFilter.value);
  if (!sessions) return null;
  return (
    <Screen title="Flights" kicker={filtering ? 'Flights that match your filter.' : 'Your logbook, by session.'}>
      <FilterBar />
      {filtering ? (
        <FilteredFlights />
      ) : sessions.length === 0 ? (
        <p class={styles.empty}>No sessions yet. Start one on the Fly tab.</p>
      ) : (
        <ul class={styles.cards}>
          {sessions.map((s) => (
            <li key={s.id}>
              <a class={styles.card} href={hrefFor('flights', String(s.id))}>
                <span class={styles.cardTop}>
                  <span>
                    {dayLabel(s.startedAt)} · {s.spotName}
                  </span>
                  <span>{airtime(s.seconds)}</span>
                </span>
                <span class={styles.facts}>
                  {MODE_LABELS[s.mode]} · {flightsLabel(s.flights)}
                  {s.running && ' · running now'}
                </span>
                {(s.crashes > 0 || s.stopMissed > 0 || s.skippedChecklist) && (
                  <span class={styles.marks}>
                    {s.crashes > 0 && <span class={styles.mark}>{s.crashes > 1 ? `Crash ×${s.crashes}` : 'Crash'}</span>}
                    {s.stopMissed > 0 && <span class={styles.mark}>Stop missed</span>}
                    {s.skippedChecklist && <span class={styles.mark}>Checklist skipped</span>}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}
