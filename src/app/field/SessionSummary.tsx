import type { SessionSummary as Summary, StaleNotice } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { AccidentAnswer } from './AccidentAnswer';
import { clockTime, formatTimer } from './use-field';
import styles from './Field.module.css';

/** The once-only line after a stale close. */
export function StaleLine({ notice }: { notice: StaleNotice }) {
  const logbook = useLogbook();
  return (
    <div class={styles.staleLine} role="status">
      <p>
        Session at {notice.spotName} ended at {clockTime(notice.endedAt)}
      </p>
      <button type="button" class={styles.secondary} onClick={() => void logbook.acknowledgeSession(notice.sessionId)}>
        Got it
      </button>
    </div>
  );
}

/** Fly right after End: what the session amounted to. Done returns to start-session. */
export function SessionSummary({ summary }: { summary: Summary }) {
  const logbook = useLogbook();
  return (
    <section aria-label="Session summary" class={styles.summary}>
      <h2 class={styles.heading}>Session at {summary.spot.name}</h2>
      <p class={styles.hint}>
        {clockTime(summary.startedAt)} to {clockTime(summary.endedAt)}
      </p>
      <dl class={styles.stats}>
        <div>
          <dt>Flights</dt>
          <dd>{summary.flightCount}</dd>
        </div>
        <div>
          <dt>Airtime</dt>
          <dd>{formatTimer(summary.totalSeconds)}</dd>
        </div>
        <div>
          <dt>Longest</dt>
          <dd>{formatTimer(summary.longestSeconds)}</dd>
        </div>
        <div>
          <dt>Crashes</dt>
          <dd>{summary.crashes}</dd>
        </div>
      </dl>
      {summary.flightCount > 0 && (
        <>
          <Lines title="Packs" lines={summary.packs.map((p) => ({ key: p.number, ...p }))} />
          <Lines title="Aircraft" lines={summary.aircraft.map((a) => ({ key: a.id, ...a }))} />
        </>
      )}
      {summary.notes.length > 0 && (
        <>
          <h3 class={styles.subheading}>Notes</h3>
          <ul class={styles.summaryList}>
            {summary.notes.map((n) => (
              <li key={n.flightId}>
                Pack {n.pack} · {n.aircraft}
                {n.crash && <strong class={styles.crashTag}> Crash</strong>}: {n.note}
              </li>
            ))}
          </ul>
        </>
      )}
      {summary.mode === 'part107' && summary.crashFlights.some((f) => f.accident !== undefined) && (
        <>
          <h3 class={styles.subheading}>Crashes</h3>
          <ul class={styles.summaryList}>
            {summary.crashFlights.map(
              (f) =>
                f.accident !== undefined && (
                  <li key={f.flightId}>
                    Pack {f.pack} · {f.aircraft}
                    <AccidentAnswer flightId={f.flightId} accident={f.accident} reportedOn={f.reportedOn} />
                  </li>
                ),
            )}
          </ul>
        </>
      )}
      {summary.stopMissed.length > 0 && (
        <>
          <h3 class={styles.subheading}>Stop missed</h3>
          <ul class={styles.summaryList}>
            {summary.stopMissed.map((f) => (
              <li key={f.flightId}>
                Pack {f.pack} · {f.aircraft}, started {clockTime(f.startedAt)}
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" class={styles.primary} onClick={() => void logbook.acknowledgeSession(summary.sessionId)}>
        Done
      </button>
    </section>
  );
}

function Lines({ title, lines }: { title: string; lines: { key: number; name: string; flights: number; seconds: number }[] }) {
  return (
    <>
      <h3 class={styles.subheading}>{title}</h3>
      <ul class={styles.summaryList}>
        {lines.map((l) => (
          <li key={l.key} class={styles.summaryRow}>
            <span>{l.name}</span>
            <span>
              {l.flights} {l.flights === 1 ? 'flight' : 'flights'} · {formatTimer(l.seconds)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
