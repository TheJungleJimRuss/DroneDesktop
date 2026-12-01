import type { FilteredFlight } from '../../logbook';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { flightFilter } from './filter-state';
import { airtime, dayLabel, flightsLabel, MODE_LABELS } from './format';
import styles from './Filter.module.css';

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** The Flights tab with a filter on: matching flights, newest first, under date headers. Each opens its session. */
export function FilteredFlights() {
  const filter = flightFilter.value;
  const flights = useQuery((l) => l.flightsMatching(filter), [JSON.stringify(filter)]);
  if (!flights) return null;
  if (flights.length === 0) return <p class={styles.hint}>No flights match this filter.</p>;
  const days: { date: string; startedAt: string; flights: FilteredFlight[] }[] = [];
  for (const f of flights) {
    const day = days[days.length - 1];
    if (day?.date === f.date) day.flights.push(f);
    else days.push({ date: f.date, startedAt: f.startedAt, flights: [f] });
  }
  return (
    <div>
      <p class={styles.hint} role="status">
        {flightsLabel(flights.length)} match.
      </p>
      {days.map((day) => (
        <section key={day.date} aria-label={dayLabel(day.startedAt)}>
          <h2 class={styles.dateHeading}>{dayLabel(day.startedAt)}</h2>
          <ul class={styles.list}>
            {day.flights.map((f) => (
              <li key={f.id}>
                <a class={styles.flight} href={hrefFor('flights', String(f.sessionId))}>
                  <span class={styles.main}>
                    {f.aircraftName} · Pack {f.packId}
                  </span>
                  <span class={styles.time}>{f.stopMissed ? '0 min' : airtime(f.durationSeconds)}</span>
                  <span class={styles.sub}>
                    {clock(f.startedAt)} · {f.spotName} · {MODE_LABELS[f.mode]}
                  </span>
                  {(f.crash || f.stopMissed) && (
                    <span class={styles.mark}>{[f.crash && 'Crash', f.stopMissed && 'Stop missed'].filter(Boolean).join(' · ')}</span>
                  )}
                  {f.note && <span class={styles.sub}>{f.note}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
