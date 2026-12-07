import { useRef, useState } from 'preact/hooks';
import type { BackupSummary, SyncQuestion } from '../../logbook';
import { formatDay } from '../backup/BackupPage';
import styles from '../backup/Backup.module.css';
import { Sheet, SheetCloseButton, useSheetClose } from '../field/Sheet';
import type { Sync } from './sync-controller';

export const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Side({ label, summary }: { label: string; summary: BackupSummary }) {
  const { flights, aircraft, packs, gear, spots, newestFlightAt } = summary;
  return (
    <div>
      <p>
        <b>{label}</b>
      </p>
      <p>
        {[count(flights, 'flight'), `${aircraft} aircraft`, count(packs, 'pack'), `${gear} gear`, count(spots, 'spot')].join(' · ')}
      </p>
      <p>{newestFlightAt ? `Newest flight ${formatDay(newestFlightAt)}` : 'No flights'}</p>
    </div>
  );
}

interface Props {
  sync: Sync;
  question: SyncQuestion;
  onClose(): void;
}

/**
 * The two questions sync asks. First sync: Replace, or Cancel (which leaves sync off). Both sides changed: keep
 * one, or decide later, which changes nothing.
 */
export function SyncSheet({ sync, question: asked, onClose }: Props) {
  const [question, setQuestion] = useState(asked);
  const answered = useRef(false);
  const first = question.outcome === 'confirm-replace';
  return (
    <Sheet
      title={first ? "Replace this device's logbook?" : 'Which one to keep?'}
      onClose={() => {
        // sync is off either way; only the provider's own sign-out can fail
        if (first && !answered.current) sync.turnOff().catch((error: unknown) => console.warn('Sign-out failed', error));
        onClose();
      }}
    >
      <Answers sync={sync} question={question} onAsked={setQuestion} onAnswered={() => (answered.current = true)} />
    </Sheet>
  );
}

function Answers({
  sync,
  question,
  onAsked,
  onAnswered,
}: {
  sync: Sync;
  question: SyncQuestion;
  onAsked(question: SyncQuestion): void;
  onAnswered(): void;
}) {
  const close = useSheetClose();
  const [problem, setProblem] = useState('');
  const [moved, setMoved] = useState(false);
  const busy = sync.busy.value;
  const first = question.outcome === 'confirm-replace';
  const { synced, device, revision } = question;

  async function answer(keep: 'device' | 'synced') {
    setProblem('');
    setMoved(false);
    const result = await sync.answer({ keep, revision });
    if (result.outcome === 'conflict' || result.outcome === 'confirm-replace') {
      onAsked(result);
      setMoved(true);
    } else if (result.outcome === 'failed') setProblem("Couldn't sync. Check your connection and try again.");
    else if (result.outcome === 'flight-running') setProblem('Stop the running flight first.');
    else if (result.outcome === 'held') setProblem("Finish what's open in the other tab, then choose again.");
    else {
      // done, or refused: closing is not a Cancel, which would wipe the reason the page shows
      onAnswered();
      close();
    }
  }

  return (
    <>
      <div class={styles.summary}>
        <Side label={`Synced copy, sent from a ${synced.device} ${formatWhen(synced.writtenAt)}`} summary={synced} />
        <Side label="This device" summary={device} />
      </div>
      {moved && <p class={styles.warn}>The synced copy changed while you were deciding. Check again.</p>}
      <p class={styles.note}>
        {first
          ? 'Replace puts the synced copy on this device. What is here now is kept as a safety copy.'
          : 'Keep the synced copy, and what is here now is kept as a safety copy. Keep this device, and it replaces the synced copy; the other device keeps its own as a safety copy when it takes this one.'}
      </p>
      <p class={styles.warn} role="alert">
        {problem}
      </p>
      <div class={styles.sheetActions}>
        {!first && (
          <button type="button" class={styles.primary} disabled={busy} onClick={() => void answer('device')}>
            Keep this device
          </button>
        )}
        <button type="button" class={styles.primary} disabled={busy} onClick={() => void answer('synced')}>
          {first ? 'Replace' : 'Keep synced copy'}
        </button>
        <SheetCloseButton class={styles.secondary} disabled={busy}>
          {first ? 'Cancel' : 'Decide later'}
        </SheetCloseButton>
      </div>
    </>
  );
}
