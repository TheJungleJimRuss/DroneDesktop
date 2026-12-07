import { useEffect, useState } from 'preact/hooks';
import type { BackupFile, SafetySlot, SyncQuestion, SyncRefusal } from '../../logbook';
import styles from '../backup/Backup.module.css';
import { saveBackupFile } from '../backup/save-file';
import { ConfirmSheet } from '../flights/ConfirmSheet';
import { useLogbook } from '../logbook-context';
import { BackToMore } from '../screens/BackLink';
import { Screen } from '../screens/Screen';
import { useQuery } from '../use-query';
import { PopupBlockedError } from './provider';
import { isQuestion, useSync, type SyncRun } from './sync-controller';
import { formatWhen, SyncSheet } from './SyncSheet';
import own from './Sync.module.css';

export const SYNC_KICKER = 'The same logbook on your phone and computer.';

const REFUSALS: Record<SyncRefusal, string> = {
  'newer-format': 'The synced copy is from a newer version of the app. Update this app to sync.',
  'too-large': 'This logbook is too large to sync. It and your backups are unaffected.',
  corrupt: "The synced copy can't be read. Nothing was changed.",
};

const PAUSED: Record<SyncQuestion['outcome'], string> = {
  conflict: 'Paused: this device and the synced copy both changed.',
  'confirm-replace': "Paused: this device's logbook has not been replaced yet.",
  'confirm-send': 'Paused: nothing has been sent to this account yet.',
};

const REVIEW: Record<SyncQuestion['outcome'], string> = {
  conflict: 'Choose which to keep',
  'confirm-replace': 'Review replacement',
  'confirm-send': 'Review sending',
};

const NO_SIGN_IN = "Couldn't sign in. Check your connection and try again.";

/** The current state in one line. `synced` says whether this device has ever synced. */
function stateLine(on: boolean, busy: boolean, waiting: SyncQuestion['outcome'] | undefined, last: SyncRun | undefined, synced: boolean): string {
  if (busy) return 'Syncing…';
  if (last?.outcome === 'refused') return REFUSALS[last.reason];
  if (!on && last?.outcome === 'signed-out') return "Couldn't sign in. Tap Turn on sync to try again.";
  if (!on) return 'Off. The logbook stays on this device only.';
  // nothing, a waiting choice included, can happen until the pilot signs in again
  if (last?.outcome === 'signed-out') return "You're signed out of Google. Tap Sign out, then Turn on sync.";
  // a choice still waiting outranks how the latest try ended, as on Today
  if (waiting) return PAUSED[waiting];
  switch (last?.outcome) {
    case 'failed':
      return "Couldn't sync. Check your connection and try again.";
    case 'flight-running':
      return 'Waiting for the running flight to stop.';
    case 'held':
      return `Waiting to bring in changes until you finish what's open${last.elsewhere ? ' in another tab' : ''}.`;
    case 'nothing':
      return synced ? 'Synced. Nothing new.' : 'Nothing to sync yet. Waiting for another device to send its logbook.';
    case 'sent':
    case 'applied':
      return 'Synced.';
    default:
      return 'On.';
  }
}

/** More › Sync: turn it on or sign out, how it stands, the choices it asks for, and the safety copy. */
export function SyncPage() {
  const sync = useSync()!; // More shows this page only when there is a sync
  const account = sync.account.value;
  const status = useQuery((l) => l.syncStatus(account?.id), [account?.id]);
  const [question, setQuestion] = useState<SyncQuestion | null>(null);
  const [problem, setProblem] = useState('');
  // fetched now, so that Turn on sync can open the Google window within the tap
  useEffect(() => {
    const warmUp = () => {
      if (navigator.onLine) void sync.prepare();
    };
    warmUp();
    window.addEventListener('online', warmUp);
    return () => window.removeEventListener('online', warmUp);
  }, [sync]);
  const on = sync.on.value;
  const busy = sync.busy.value;
  const last = sync.last.value;
  const waiting = sync.waiting.value;

  /** Runs what the pilot tapped, and opens the sheet if it came back with a question. */
  async function act(task: () => Promise<SyncRun | undefined>, failure: string) {
    setProblem('');
    try {
      const result = await task();
      if (result && isQuestion(result)) setQuestion(result);
      // the state line keeps saying a choice waits, so why it didn't open is said here
      else if (sync.waiting.peek() && result?.outcome === 'failed') setProblem("Couldn't sync. Check your connection and try again.");
      else if (sync.waiting.peek() && result?.outcome === 'flight-running') setProblem('Stop the running flight to choose.');
    } catch (error) {
      console.warn(failure, error);
      setProblem(error instanceof PopupBlockedError ? 'The sign-in window was blocked. Tap Turn on sync again.' : failure);
    }
  }

  const signInState = sync.signInState.value;
  /** Opens the Google window only if it can do so within this tap; otherwise gets ready and asks for another. */
  function turnOn() {
    if (signInState === 'ready') return void act(sync.turnOn, NO_SIGN_IN);
    setProblem('');
    void sync.prepare().then((ready) => setProblem(ready ? 'Ready. Tap Turn on sync again.' : NO_SIGN_IN));
  }

  return (
    <Screen title="Sync" kicker={SYNC_KICKER}>
      <BackToMore />
      <p class={own.state} role="status" aria-live="polite">
        {stateLine(on, busy, waiting, last, status?.lastSyncAt !== undefined)}
      </p>
      {status && (on || status.lastSyncAt) && (
        <div class={styles.facts}>
          {on && account && (
            <p class={`${styles.fact} ${own.account}`}>
              Signed in as <b>{account.email}</b>
            </p>
          )}
          <p class={styles.fact}>
            Last sync: <b>{status.lastSyncAt ? formatWhen(status.lastSyncAt) : 'never'}</b>
          </p>
        </div>
      )}
      <div class={styles.actions}>
        {on ? (
          <>
            {/* a question is always asked afresh, so its counts are current */}
            <button type="button" class={styles.primary} disabled={busy} onClick={() => void act(sync.run, "Couldn't sync.")}>
              {waiting ? REVIEW[waiting] : 'Sync now'}
            </button>
            <button type="button" class={styles.secondary} disabled={busy} onClick={() => void act(async () => void (await sync.turnOff()), "Couldn't sign out of Google. Sync is off.")}>
              Sign out
            </button>
          </>
        ) : (
          <button type="button" class={styles.primary} disabled={busy || signInState === 'preparing'} onClick={turnOn}>
            {signInState === 'preparing' ? 'Getting ready…' : 'Turn on sync'}
          </button>
        )}
      </div>
      <p class={styles.note}>{on ? 'Signing out keeps the logbook on this device.' : 'You sign in with Google. Only your account can read your synced copy.'}</p>
      {problem && (
        <p class={styles.warn} role="alert">
          {problem}
        </p>
      )}
      <SafetyCopies />
      {question && <SyncSheet sync={sync} question={question} onClose={() => setQuestion(null)} />}
    </Screen>
  );
}

const COPIES: Record<SafetySlot, { title: string; held: string; confirm: string }> = {
  chosen: {
    title: 'Discarded by your choice',
    held: 'What this device held when you chose the synced copy',
    confirm: 'Bring back the discarded copy?',
  },
  routine: {
    title: 'Safety copy',
    held: 'What this device held before the last update or Bring back',
    confirm: 'Bring back the safety copy?',
  },
};

/** What this device held before it was replaced; shown whether sync is on or off. */
function SafetyCopies() {
  const copies = useQuery((l) => l.safetyCopies());
  const running = useQuery((l) => l.flightRunning());
  return (
    <>
      {(['chosen', 'routine'] as const).map((slot) => {
        const copy = copies?.[slot];
        return copy && <SafetyCopy key={slot} slot={slot} copy={copy} running={running} />;
      })}
    </>
  );
}

function SafetyCopy({ slot, copy, running }: { slot: SafetySlot; copy: BackupFile; running: boolean | undefined }) {
  const logbook = useLogbook();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const { title, held, confirm } = COPIES[slot];

  async function save(file: BackupFile) {
    setProblem('');
    setMessage('');
    try {
      const result = await saveBackupFile(file);
      if (result === 'cancelled') setMessage('Not saved.');
      else setMessage(result === 'downloaded' ? 'Download started. Check your Downloads folder.' : 'Saved.');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The file could not be saved');
    }
  }

  return (
    <section class={own.safety} aria-labelledby={`safety-copy-${slot}`}>
      <h2 id={`safety-copy-${slot}`} class={own.heading}>
        {title}
      </h2>
      <p class={styles.note}>
        {held}, {formatWhen(copy.savedAt)}.
      </p>
      <div class={styles.actions}>
        <button type="button" class={styles.secondary} disabled={running !== false} onClick={() => setConfirming(true)}>
          Bring back
        </button>
        <button type="button" class={styles.secondary} onClick={() => void save(copy)}>
          Save as backup file
        </button>
      </div>
      {running && <p class={styles.note}>Stop the running flight to bring it back.</p>}
      <p class={styles.note} aria-live="polite">
        {message}
      </p>
      {problem && (
        <p class={styles.warn} role="alert">
          {problem}
        </p>
      )}
      {confirming && (
        <ConfirmSheet
          title={confirm}
          lines={['It replaces everything on this device.', 'What is here now is kept under “Safety copy”.']}
          confirm="Bring back"
          keep="Cancel"
          onConfirm={() => logbook.restoreSafetyCopy(slot)}
          onClose={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
