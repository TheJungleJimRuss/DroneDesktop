import { useState } from 'preact/hooks';
import type { FlightMode } from '../../logbook';
import { Sheet, SheetCloseButton } from '../field/Sheet';
import field from '../field/Field.module.css';
import { useLogbook } from '../logbook-context';
import { CSV_KIND, saveTextFile } from './save-file';
import styles from './Backup.module.css';

type ModeChoice = 'all' | FlightMode;
const CHOICES: [ModeChoice, string][] = [
  ['all', 'All'],
  ['recreational', 'Recreational'],
  ['part107', 'Part 107'],
];

/** Export flights: a date range (blank = all) and a mode, saved as a CSV. Not a backup, so it never resets Last backup. */
export function ExportSheet({ onClose, onDone }: { onClose(): void; onDone(message: string): void }) {
  const logbook = useLogbook();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [mode, setMode] = useState<ModeChoice>('all');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const badRange = from !== '' && to !== '' && from > to;

  async function exportNow() {
    setProblem('');
    setBusy(true);
    try {
      const file = await logbook.exportFlightsCsv({ ...(from && { from }), ...(to && { to }), ...(mode !== 'all' && { mode }) });
      if (file.count === 0) {
        setProblem('No flights match that range and mode.');
        return;
      }
      const result = await saveTextFile(file, CSV_KIND);
      if (result === 'cancelled') return;
      const flights = file.count === 1 ? '1 flight' : `${file.count} flights`;
      onDone(result === 'downloaded' ? `Export started, ${flights}. Check your Downloads folder.` : `Exported ${flights}.`);
      onClose();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'The export could not be saved');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Export flights" onClose={onClose}>
      <div class={field.details}>
        <label class={field.field}>
          <span class={field.label}>
            From <span class={field.optional}>(blank = first flight)</span>
          </span>
          <input class={field.input} type="date" value={from} onInput={(e) => setFrom(e.currentTarget.value)} />
        </label>
        <label class={field.field}>
          <span class={field.label}>
            To <span class={field.optional}>(blank = last flight)</span>
          </span>
          <input class={field.input} type="date" value={to} onInput={(e) => setTo(e.currentTarget.value)} />
        </label>
        <fieldset class={field.modeChoice}>
          <legend class={field.label}>Flights</legend>
          <div class={field.modePills}>
            {CHOICES.map(([value, label]) => (
              <label key={value} class={field.modePill}>
                <input type="radio" name="export-mode" checked={mode === value} onChange={() => setMode(value)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {badRange && <p class={styles.warn}>The first date is after the last.</p>}
      <div class={styles.sheetActions}>
        <button type="button" class={styles.primary} disabled={busy || badRange} onClick={() => void exportNow()}>
          Export CSV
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
