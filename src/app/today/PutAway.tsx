import { useState } from 'preact/hooks';
import type { BackupRow, PutAwayList, PutAwayRow, StopMissedRow, UsedPacksRow } from '../../logbook';
import { saveBackupFile } from '../backup/save-file';
import { clockTime } from '../field/use-field';
import { useLogbook } from '../logbook-context';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { AttentionLine } from './NeedsAttention';
import styles from './Today.module.css';
import own from './PutAway.module.css';

/** "Back field session" for one session, "2 sessions" for more. */
export const putAwayWhat = (list: PutAwayList): string =>
  list.sessions.length === 1 ? `${list.sessions[0].spotName} session` : `${list.sessions.length} sessions`;

/** Today's one quiet line above needs attention; it opens the list. Absent when nothing is left. */
export function PutAwayLine() {
  const list = useQuery((l) => l.putAway());
  if (!list || list.left === 0) return null;
  return (
    <a class={own.line} href={hrefFor('today', 'put-away')}>
      <b>Put away {putAwayWhat(list)}</b> · {list.left} left
    </a>
  );
}

/**
 * The Put away list, when it has something left. With `sessionId` it shows only while that session is
 * part of it (the session page). `onDone` runs after Done for now.
 */
export function PutAway({ sessionId, onDone }: { sessionId?: number; onDone?(): void }) {
  const logbook = useLogbook();
  const list = useQuery((l) => l.putAway());
  if (!list || list.left === 0) return null;
  if (sessionId !== undefined && !list.sessions.some((s) => s.id === sessionId)) return null;
  const what = list.sessions.length === 1 ? putAwayWhat(list) : `${putAwayWhat(list)}: ${list.sessions.map((s) => s.spotName).join(', ')}`;
  return (
    <section class={own.putAway} aria-labelledby="put-away">
      <h2 id="put-away" class={own.heading}>
        Put away
      </h2>
      <p class={styles.quiet}>
        {what} · {list.left} left. Every row is optional.
      </p>
      <ul class={styles.list} role="list">
        {list.rows.map((row) => (
          <Row key={row.key} row={row} />
        ))}
      </ul>
      <button
        type="button"
        class={`${styles.button} ${own.done}`}
        onClick={() => void logbook.doneForNow().then(() => onDone?.())}
      >
        Done for now
      </button>
    </section>
  );
}

function Row({ row }: { row: PutAwayRow }) {
  switch (row.kind) {
    case 'stop-missed':
      return <StopMissed row={row} />;
    case 'used-packs':
      return <UsedPacks row={row} />;
    case 'backup':
      return <BackUp row={row} />;
    default:
      return <AttentionLine item={row} />;
  }
}

function StopMissed({ row }: { row: StopMissedRow }) {
  return (
    <li class={styles.item}>
      <span class={styles.what}>Stop missed · Pack {row.pack} · {row.aircraft}</span>
      <span class={styles.when}>Started {clockTime(row.startedAt)}</span>
      <div class={styles.actions}>
        <a
          class={styles.plain}
          href={hrefFor('flights', String(row.sessionId), String(row.flightId))}
          aria-label={`Fix end time: pack ${row.pack}, ${row.aircraft}`}
        >
          Fix end time
        </a>
      </div>
    </li>
  );
}

/** "3 packs used": Charge all / Store all, with each pack switchable to the other before confirming. */
function UsedPacks({ row }: { row: UsedPacksRow }) {
  const logbook = useLogbook();
  const [other, setOther] = useState<ReadonlySet<number>>(new Set());
  const [problem, setProblem] = useState('');
  const switched = row.numbers.filter((n) => other.has(n));
  const rest = row.numbers.filter((n) => !other.has(n));
  const toggle = (n: number) =>
    setOther((now) => {
      const next = new Set(now);
      if (!next.delete(n)) next.add(n);
      return next;
    });
  const apply = (charge: number[], store: number[]) => {
    setProblem('');
    logbook.putAwayPacks({ charge, store }).then(
      () => setOther(new Set()),
      (error: unknown) => setProblem(error instanceof Error ? error.message : String(error)),
    );
  };
  const count = row.numbers.length;
  return (
    <li class={styles.item}>
      <span class={styles.what}>
        {count} {count === 1 ? 'pack' : 'packs'} used
      </span>
      <span class={styles.when}>{count > 1 ? 'Tap a pack to do the other with it.' : 'Charge it, or store it.'}</span>
      {count > 1 && (
        <ul class={own.packs} role="list">
          {row.numbers.map((n) => (
            <li key={n}>
              <button type="button" class={own.pack} aria-pressed={other.has(n)} onClick={() => toggle(n)}>
                Pack {n}
                {other.has(n) && <span class={own.other}> · other way</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div class={styles.actions}>
        <button type="button" class={`${styles.button} ${styles.primary}`} onClick={() => apply(rest, switched)}>
          {switched.length ? `Charge ${rest.length}, store ${switched.length}` : 'Charge all'}
        </button>
        <button type="button" class={styles.button} onClick={() => apply(switched, rest)}>
          {switched.length ? `Store ${rest.length}, charge ${switched.length}` : 'Store all'}
        </button>
      </div>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </li>
  );
}

/** Back up: the same save as More › Backup; it ticks only when the save or share succeeded. */
function BackUp({ row }: { row: BackupRow }) {
  const logbook = useLogbook();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const backUp = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await saveBackupFile(await logbook.createBackup());
      if (result === 'cancelled') setMessage('Not saved, so it does not count as a backup.');
      else await logbook.markBackedUp();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The backup could not be saved');
    } finally {
      setBusy(false);
    }
  };
  return (
    <li class={styles.item}>
      <span class={styles.what}>Back up</span>
      <span class={styles.when}>
        {row.flights} {row.flights === 1 ? 'flight' : 'flights'} not in a backup yet
      </span>
      <div class={styles.actions}>
        <button type="button" class={`${styles.button} ${styles.primary}`} disabled={busy} onClick={() => void backUp()}>
          Back up
        </button>
      </div>
      <p class={styles.problem} role="alert">
        {message}
      </p>
    </li>
  );
}
