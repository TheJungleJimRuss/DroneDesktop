import { useRef, useState } from 'preact/hooks';
import { BackupError, type BackupFile, type RestorePreview, type StorageStatus } from '../../logbook';
import { Sheet, SheetCloseButton } from '../field/Sheet';
import { useLogbook } from '../logbook-context';
import { BackToMore } from '../screens/BackLink';
import { Screen } from '../screens/Screen';
import { useHoldSync } from '../sync/holds';
import { useSync } from '../sync/sync-controller';
import { useQuery } from '../use-query';
import { ExportSheet } from './ExportSheet';
import { saveBackupFile } from './save-file';
import styles from './Backup.module.css';

const KICKER = 'One file with everything, kept off this device.';

/** An iPhone or iPad browsing in Safari rather than from the Home Screen: its storage is separate and can be cleared. */
export function isIosSafariTab(): boolean {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || matchMedia('(display-mode: standalone)').matches;
  return ios && !standalone;
}

export function storageLine(status: StorageStatus, iosTab = isIosSafariTab()): string {
  if (iosTab) return 'Storage: Install to Home Screen first';
  return status === 'protected' ? 'Storage: protected' : 'Storage: not protected, back up often';
}

export const formatDay = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** More › Backup: Back up, Export flights, Restore, the last backup date and storage status. */
export function BackupPage() {
  const logbook = useLogbook();
  const status = useQuery((l) => l.backupStatus());
  const running = useQuery((l) => l.flightRunning());
  const [message, setMessage] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pending, setPending] = useState<{ text: string; preview: RestorePreview } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  // incoming sync data starts the screen over, which would drop the file being chosen
  useHoldSync(picking || pending !== null);

  /** Builds the file, saves it, and counts it as a backup only when the save or share succeeded. */
  async function backUp(): Promise<boolean> {
    const file: BackupFile = await logbook.createBackup();
    const result = await saveBackupFile(file);
    if (result === 'cancelled') return false;
    await logbook.markBackedUp();
    setMessage(result === 'downloaded' ? 'Backup started. Check your Downloads folder.' : 'Backup saved.');
    return true;
  }

  async function onBackUp() {
    setProblem('');
    setMessage('');
    setBusy(true);
    try {
      if (!(await backUp())) setMessage('Not saved, so it does not count as a backup.');
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The backup could not be saved');
    } finally {
      setBusy(false);
    }
  }

  async function onFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return setPicking(false);
    setProblem('');
    setMessage('');
    try {
      const text = await file.text();
      setPending({ text, preview: await logbook.previewRestore(text) });
    } catch (error) {
      setProblem(error instanceof BackupError ? error.message : 'That file could not be read');
    } finally {
      setPicking(false);
    }
  }

  return (
    <Screen title="Backup" kicker={KICKER}>
      <BackToMore />
      <div class={styles.actions}>
        <button type="button" class={styles.primary} disabled={busy} onClick={() => void onBackUp()}>
          Back up
        </button>
        <button type="button" class={styles.secondary} onClick={() => setExporting(true)}>
          Export flights
        </button>
        <button
          type="button"
          class={styles.secondary}
          disabled={running !== false}
          onClick={() => {
            setPicking(true);
            picker.current?.click();
          }}
        >
          Restore
        </button>
        <input
          ref={picker}
          class={styles.hidden}
          type="file"
          accept=".txt,text/plain"
          aria-label="Backup file"
          onChange={(e) => void onFile(e)}
          onCancel={() => setPicking(false)}
        />
      </div>
      {running && <p class={styles.note}>Stop the running flight to restore.</p>}
      <p class={styles.note} role="status" aria-live="polite">
        {message}
      </p>
      {problem && (
        <p class={styles.warn} role="alert">
          {problem}
        </p>
      )}
      {status && (
        <div class={styles.facts}>
          <p class={styles.fact}>
            Last backup: <b>{status.lastBackupAt ? formatDay(status.lastBackupAt) : 'never'}</b>
          </p>
          <p class={styles.fact}>{storageLine(status.storage)}</p>
        </div>
      )}
      {exporting && <ExportSheet onClose={() => setExporting(false)} onDone={(text) => (setProblem(''), setMessage(text))} />}
      {pending && (
        <RestoreSheet
          preview={pending.preview}
          onClose={() => setPending(null)}
          onSafety={backUp}
          onReplace={async () => {
            await logbook.restoreBackup(pending.text);
            // everything on screen, the theme included, comes from the restored data
            location.reload();
          }}
        />
      )}
    </Screen>
  );
}

function RestoreSheet({
  preview,
  onClose,
  onSafety,
  onReplace,
}: {
  preview: RestorePreview;
  onClose(): void;
  onSafety(): Promise<boolean>;
  onReplace(): Promise<void>;
}) {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [safe, setSafe] = useState(false);
  const { file, device } = preview;
  const syncing = useSync()?.on.value ?? false;
  const run = async (task: () => Promise<void>) => {
    setProblem('');
    setBusy(true);
    try {
      await task();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Something went wrong. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title="Replace everything?" onClose={onClose}>
      <div class={styles.summary}>
        <p>
          <b>File:</b> {file.flights} flights, saved {formatDay(file.savedAt)}
        </p>
        <p>
          <b>This device:</b> {device.flights} flights
        </p>
      </div>
      {preview.deviceIsNewer && <p class={styles.warn}>This device has newer flights than the file. Restoring will lose them.</p>}
      <p class={styles.note}>Restore replaces everything on this device with the file.</p>
      {syncing && <p class={styles.warn}>Sync is on: the restored data will also replace the synced copy.</p>}
      <div class={styles.sheetActions}>
        <button type="button" class={styles.secondary} disabled={busy} onClick={() => void run(async () => setSafe(await onSafety()))}>
          {safe ? 'Safety backup saved' : 'Save a safety backup first'}
        </button>
        <button type="button" class={styles.primary} disabled={busy} onClick={() => void run(onReplace)}>
          Replace everything
        </button>
        <SheetCloseButton class={styles.secondary} disabled={busy}>
          Cancel
        </SheetCloseButton>
      </div>
      {problem && (
        <p class={styles.warn} role="alert">
          {problem}
        </p>
      )}
    </Sheet>
  );
}
