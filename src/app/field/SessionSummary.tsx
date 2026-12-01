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

/** A line's place in the summary's fade-up (`--i`, spec motion-polish §4); the CSS caps the stagger at 6. */
type Line = { '--i': number };

/** Hands out `--i` 0, 1, 2… to the summary's lines in order. A heading and its list share one. */
function lineCounter(): () => Line {
  let i = 0;
  return () => ({ '--i': i++ });
}

/** Fly right after End: what the session amounted to. Done returns to start-session. Its lines fade up in turn. */
export function SessionSummary({ summary }: { summary: Summary }) {
  const logbook = useLogbook();
  const line = lineCounter();
  const crashes = summary.mode === 'part107' && summary.crashFlights.some((f) => f.accident !== undefined);
  return (
    <section aria-label="Session summary" class={styles.summary}>
      <h2 class={styles.heading} style={line()}>
        Session at {summary.spot.name}
      </h2>
      <p class={styles.hint} style={line()}>
        {clockTime(summary.startedAt)} to {clockTime(summary.endedAt)}
      </p>
      <dl class={styles.stats} style={line()}>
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
          <Lines title="Packs" line={line()} lines={summary.packs.map((p) => ({ key: p.number, ...p }))} />
          <Lines title="Aircraft" line={line()} lines={summary.aircraft.map((a) => ({ key: a.id, ...a }))} />
        </>
      )}
      {summary.notes.length > 0 && <Notes line={line()} summary={summary} />}
      {crashes && <Crashes line={line()} summary={summary} />}
      {summary.stopMissed.length > 0 && <StopMissed line={line()} summary={summary} />}
      <button type="button" class={styles.primary} style={line()} onClick={() => void logbook.acknowledgeSession(summary.sessionId)}>
        Done
      </button>
    </section>
  );
}

function Notes({ line, summary }: { line: Line; summary: Summary }) {
  return (
    <>
      <h3 class={styles.subheading} style={line}>
        Notes
      </h3>
      <ul class={styles.summaryList} style={line}>
        {summary.notes.map((n) => (
          <li key={n.flightId}>
            Pack {n.pack} · {n.aircraft}
            {n.crash && <strong class={styles.crashTag}> Crash</strong>}: {n.note}
          </li>
        ))}
      </ul>
    </>
  );
}

function Crashes({ line, summary }: { line: Line; summary: Summary }) {
  return (
    <>
      <h3 class={styles.subheading} style={line}>
        Crashes
      </h3>
      <ul class={styles.summaryList} style={line}>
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
  );
}

function StopMissed({ line, summary }: { line: Line; summary: Summary }) {
  return (
    <>
      <h3 class={styles.subheading} style={line}>
        Stop missed
      </h3>
      <ul class={styles.summaryList} style={line}>
        {summary.stopMissed.map((f) => (
          <li key={f.flightId}>
            Pack {f.pack} · {f.aircraft}, started {clockTime(f.startedAt)}
          </li>
        ))}
      </ul>
    </>
  );
}

function Lines({ title, line, lines }: { title: string; line: Line; lines: { key: number; name: string; flights: number; seconds: number }[] }) {
  return (
    <>
      <h3 class={styles.subheading} style={line}>
        {title}
      </h3>
      <ul class={styles.summaryList} style={line}>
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
