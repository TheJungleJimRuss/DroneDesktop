import { filterIsOn, type SessionListItem } from '../../logbook';
import { useQuery } from '../use-query';
import { hrefFor } from '../router';
import { Screen } from '../screens/Screen';
import { viewport } from '../viewport';
import { FilterBar } from './FilterBar';
import { FilteredFlights } from './FilteredFlights';
import { flightFilter } from './filter-state';
import { airtime, dayLabel, flightsLabel, MODE_LABELS } from './format';
import { SessionPage } from './SessionPage';
import styles from './Flights.module.css';

/**
 * `#/flights`: sessions, newest first. Cards on a phone; from tablet width a session table, with the
 * `picked` session's page below it.
 */
export function SessionList({ picked }: { picked?: number }) {
  const sessions = useQuery((l) => l.sessionList());
  const filtering = filterIsOn(flightFilter.value);
  const table = viewport.value !== 'phone';
  if (!sessions) return null;
  return (
    <Screen title="Flights" kicker={filtering ? 'Flights that match your filter.' : 'Your logbook, by session.'} board={table}>
      <FilterBar />
      {filtering ? (
        <FilteredFlights />
      ) : sessions.length === 0 ? (
        <p class={styles.empty}>No sessions yet. Start one on the Fly tab.</p>
      ) : table ? (
        <>
          <SessionTable sessions={sessions} picked={picked} />
          {picked !== undefined && <SessionPage key={picked} id={picked} embedded />}
        </>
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
                <Marks session={s} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

function Marks({ session: s }: { session: SessionListItem }) {
  if (!(s.crashes > 0 || s.stopMissed > 0 || s.skippedChecklist)) return null;
  return (
    <span class={styles.marks}>
      {s.crashes > 0 && <span class={styles.mark}>{s.crashes > 1 ? `Crash ×${s.crashes}` : 'Crash'}</span>}
      {s.stopMissed > 0 && <span class={styles.mark}>Stop missed</span>}
      {s.skippedChecklist && <span class={styles.mark}>Checklist skipped</span>}
    </span>
  );
}

/** The wide Flights view: one row per session; the date opens it below, and the whole row is its tap target. */
function SessionTable({ sessions, picked }: { sessions: SessionListItem[]; picked?: number }) {
  return (
    <div class={styles.tableWrap}>
      <table class={styles.table}>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Spot</th>
            <th scope="col" class={styles.desktopOnly}>
              Mode
            </th>
            <th scope="col">Flights</th>
            <th scope="col">Airtime</th>
            <th scope="col">
              <span class="sr-only">Marks</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sessions.map((s) => (
            <tr key={s.id} class={styles.tableRow} aria-current={s.id === picked ? 'true' : undefined}>
              <td>
                <a class={styles.rowOpen} href={hrefFor('flights', String(s.id))} aria-label={`${dayLabel(s.startedAt)} · ${s.spotName}`}>
                  {dayLabel(s.startedAt)}
                </a>
              </td>
              <td class={styles.spotCell}>{s.spotName}</td>
              <td class={styles.desktopOnly}>{MODE_LABELS[s.mode]}</td>
              <td>
                {s.flights}
                {s.running && ' · running now'}
              </td>
              <td>{airtime(s.seconds)}</td>
              <td>
                <Marks session={s} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
