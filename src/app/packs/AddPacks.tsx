import { useState } from 'preact/hooks';
import { useLogbook } from '../logbook-context';
import { returnTo, type Tab } from '../router';
import { Screen } from '../screens/Screen';
import { useUnsavedInput } from '../sync/holds';
import { useQuery } from '../use-query';
import { FitsPicker } from './FitsPicker';
import styles from './Packs.module.css';

const CELLS = [1, 2, 3, 4, 5, 6];
const MAX_COUNT = 99;

/** Add packs: how many, optional cells and capacity, and which aircraft they fit. */
export function AddPacks({ fromAircraft, back }: { fromAircraft?: number; back: { tab: Tab; rest: string[] } }) {
  const logbook = useLogbook();
  const aircraft = useQuery((l) => l.aircraftGearList().then((list) => list.aircraft.flatMap((g) => g.items)));
  const [count, setCount] = useState(1);
  const [cells, setCells] = useState<number | undefined>(undefined);
  const [capacity, setCapacity] = useState('');
  const [fits, setFits] = useState<number[] | undefined>(undefined);
  const [problem, setProblem] = useState('');
  useUnsavedInput([count, cells, capacity, fits]); // saving and Cancel both leave the page
  const leave = () => returnTo(back.tab, ...back.rest);
  if (!aircraft) return null;

  // preticked: the aircraft whose page opened this, else the only aircraft
  const active = aircraft.filter((a) => !a.retired);
  const preticked = fromAircraft !== undefined ? [fromAircraft] : active.length === 1 ? [active[0].id] : [];
  const ticked = fits ?? preticked;

  const submit = (event: Event) => {
    event.preventDefault();
    setProblem('');
    const mah = capacity.trim() ? Number(capacity) : undefined;
    logbook
      .addPacks({ count, cells, capacity: mah, fits: ticked })
      .then(leave)
      .catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };

  return (
    <Screen title="Add packs" kicker="Numbered for you, in Storage to start.">
      <form class={styles.form} onSubmit={submit}>
        <div class={styles.field} role="group" aria-labelledby="how-many">
          <span class={styles.label} id="how-many">
            How many
          </span>
          <div class={styles.stepper}>
            <button type="button" class={styles.step} aria-label="Fewer" disabled={count <= 1} onClick={() => setCount(count - 1)}>
              −
            </button>
            <output class={styles.count} aria-live="polite">
              {count}
            </output>
            <button
              type="button"
              class={styles.step}
              aria-label="More"
              disabled={count >= MAX_COUNT}
              onClick={() => setCount(count + 1)}
            >
              +
            </button>
          </div>
        </div>
        <fieldset class={styles.fieldset}>
          <legend class={styles.label}>
            Cells <span class={styles.optional}>(optional)</span>
          </legend>
          <div class={styles.ticks}>
            <label class={styles.tick}>
              <input type="radio" name="cells" checked={cells === undefined} onChange={() => setCells(undefined)} />
              <span>Not set</span>
            </label>
            {CELLS.map((n) => (
              <label key={n} class={styles.tick}>
                <input type="radio" name="cells" checked={cells === n} onChange={() => setCells(n)} />
                <span>{n}S</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label class={styles.field}>
          <span class={styles.label}>
            Capacity in mAh <span class={styles.optional}>(optional)</span>
          </span>
          <input
            class={styles.input}
            inputMode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            value={capacity}
            onInput={(e) => setCapacity(e.currentTarget.value)}
          />
        </label>
        <div class={styles.field}>
          <span class={styles.label}>Fits</span>
          <FitsPicker aircraft={aircraft} value={ticked} onChange={setFits} />
        </div>
        <div class={styles.actions}>
          <button type="submit" class={styles.primary}>
            {count === 1 ? 'Add pack' : `Add ${count} packs`}
          </button>
          <button type="button" class={styles.secondary} onClick={leave}>
            Cancel
          </button>
        </div>
      </form>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </Screen>
  );
}
