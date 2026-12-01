import { useEffect, useState } from 'preact/hooks';
import { useLogbook } from '../logbook-context';
import { useQuery } from '../use-query';
import { Sheet, SheetCloseButton } from './Sheet';
import styles from './Field.module.css';

/**
 * The session's preflight check: its items ticked one by one. With `onStart` (the session's first Start
 * opened it) it offers "Done · Start" once every item is ticked and "Start anyway" always; otherwise it just closes.
 */
export function PreflightSheet({
  sessionId,
  onStart,
  onClose,
}: {
  sessionId: number;
  /** Lets the first Start through. Rejects with the reason if the flight can't start. */
  onStart?: () => Promise<unknown>;
  onClose(): void;
}) {
  const logbook = useLogbook();
  const [problem, setProblem] = useState('');
  const fail = (error: unknown) => setProblem(error instanceof Error ? error.message : String(error));
  // The first look copies the checklist into the session; later looks (and ticks) read it back.
  useEffect(() => void logbook.openPreflight(sessionId).catch(fail), [logbook, sessionId]);
  const check = useQuery((l) => l.preflight(sessionId), [sessionId]);

  const tick = (itemId: number, ticked: boolean) => {
    setProblem('');
    logbook.tickPreflightItem(sessionId, itemId, ticked).catch(fail);
  };
  const start = () => {
    setProblem('');
    onStart?.().then(onClose, fail);
  };
  const all = check !== undefined && check.ticked === check.total;

  return (
    <Sheet title="Preflight checklist" onClose={onClose}>
      {check && (
        <>
          <p class={styles.sheetLine}>
            {check.ticked} of {check.total} ticked
          </p>
          <ul class={styles.checkList}>
            {check.items.map((item) => (
              <li key={item.id}>
                <label class={styles.checkItem}>
                  <span class={styles.checkBox}>
                    <input type="checkbox" checked={item.tickedAt !== undefined} onChange={(e) => tick(item.id, e.currentTarget.checked)} />
                    {/* the drawn tick, so it can scale in (motion-polish §3); the input carries the state */}
                    <svg class={styles.checkMark} viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  <span>{item.text}</span>
                </label>
              </li>
            ))}
          </ul>
        </>
      )}
      <div class={styles.actions}>
        {onStart ? (
          <>
            {all && (
              <button type="button" class={styles.primary} onClick={start}>
                Done · Start
              </button>
            )}
            <button type="button" class={all ? styles.secondary : styles.primary} onClick={start}>
              Start anyway
            </button>
            <SheetCloseButton class={styles.secondary}>Back</SheetCloseButton>
          </>
        ) : (
          <SheetCloseButton class={styles.primary}>Close</SheetCloseButton>
        )}
      </div>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </Sheet>
  );
}
