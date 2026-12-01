import { useState } from 'preact/hooks';
import type { FlightView } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { Sheet } from './Sheet';
import styles from './Field.module.css';

/** "09:07" for a time input, in the pilot's local time. */
const hhmm = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/**
 * Stop: a crash flag and a short note. With `ending`, it also asks when the flight ended (now, unless
 * changed) and ends the session afterwards, in the same step.
 */
export function StopSheet({ flight, ending, onClose }: { flight: FlightView; ending?: boolean; onClose(): void }) {
  const logbook = useLogbook();
  const [crash, setCrash] = useState(false);
  const [packPuffed, setPackPuffed] = useState(false);
  const [accident, setAccident] = useState(false);
  const [note, setNote] = useState('');
  const [time, setTime] = useState(() => hhmm(logbook.clock.now()));
  const [initialTime] = useState(time);
  const [problem, setProblem] = useState('');

  const submit = (event: Event) => {
    event.preventDefault();
    setProblem('');
    // only a changed time is sent; an untouched one means "now", down to the second
    let endedAt: Date | undefined;
    if (ending && time !== initialTime) {
      const [h, m] = time.split(':').map(Number);
      endedAt = logbook.clock.now();
      endedAt.setHours(h, m, 0, 0);
    }
    const stop = { crash, note, ...(packPuffed && { packPuffed }), ...(crash && flight.mode === 'part107' && { accident }), ...(endedAt && { endedAt }) };
    (ending ? logbook.endSession(stop) : logbook.stopFlight(stop)).then(onClose, (error: unknown) =>
      setProblem(error instanceof Error ? error.message : String(error)),
    );
  };

  return (
    <Sheet title={ending ? 'Stop and end session' : 'Stop flight'} onClose={onClose}>
      <p class={styles.sheetLine}>
        Pack {flight.pack.number} · {flight.aircraft.name}
      </p>
      <form class={styles.form} onSubmit={submit}>
        <label class={styles.crashTick}>
          <input type="checkbox" checked={crash} onChange={(e) => setCrash(e.currentTarget.checked)} />
          <span>Crashed</span>
        </label>
        <label class={styles.crashTick}>
          <input type="checkbox" checked={packPuffed} onChange={(e) => setPackPuffed(e.currentTarget.checked)} />
          <span>Pack puffed</span>
        </label>
        {packPuffed && <p class={styles.hint}>Pack {flight.pack.number} is flagged until you add an OK again note.</p>}
        {crash && flight.mode === 'part107' && (
          <fieldset class={styles.field}>
            <legend class={styles.label}>Anyone hurt, or over $500 damage to other property?</legend>
            <div class={styles.answerRow}>
              <label class={styles.answer}>
                <input type="radio" name="accident" checked={!accident} onChange={() => setAccident(false)} />
                <span>No</span>
              </label>
              <label class={styles.answer}>
                <input type="radio" name="accident" checked={accident} onChange={() => setAccident(true)} />
                <span>Yes</span>
              </label>
            </div>
            {accident && <p class={styles.hint}>It goes on Today as a reportable accident, to report within 10 days.</p>}
          </fieldset>
        )}
        <label class={styles.field}>
          <span class={styles.label}>
            Note <span class={styles.optional}>(optional)</span>
          </span>
          <input class={styles.input} value={note} maxLength={200} autocomplete="off" onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
        {ending && (
          <label class={styles.field}>
            <span class={styles.label}>Ended at</span>
            <input class={styles.input} type="time" required value={time} onInput={(e) => setTime(e.currentTarget.value)} />
          </label>
        )}
        <div class={styles.actions}>
          <button type="submit" class={styles.stopButton}>
            {ending ? 'Stop and end' : 'Stop'}
          </button>
          <button type="button" class={styles.secondary} onClick={onClose}>
            Cancel
          </button>
        </div>
        <p class={styles.problem} role="alert">
          {problem}
        </p>
      </form>
    </Sheet>
  );
}
