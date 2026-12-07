import { useState } from 'preact/hooks';
import { CHARGE_STATES, type ChargeState, type Pack } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { returnTo } from '../router';
import { Screen } from '../screens/Screen';
import { useUnsavedInput } from '../sync/holds';
import { useQuery } from '../use-query';
import { crashCheckLabel } from '../today/labels';
import { FitsPicker } from './FitsPicker';
import { ageLabel, cyclesLabel, specLabel, STATE_LABELS } from './labels';
import { PackNotes } from './PackNotes';
import { StateChip } from './StateChip';
import styles from './Packs.module.css';

/** `#/packs/3`: cycles, age, fits, charge state, cells and capacity, and delete. */
export function PackPage({ number }: { number: number }) {
  const pack = useQuery((l) => l.pack(number).then((p) => p ?? null), [number]);
  const aircraft = useQuery((l) => l.aircraftGearList().then((list) => list.aircraft.flatMap((g) => g.items)));
  if (pack === undefined || !aircraft) return null;
  if (pack === null) return <Screen title="Not found" kicker="This pack isn't in the logbook any more." />;
  return <Loaded pack={pack} aircraft={aircraft} />;
}

function Loaded({ pack, aircraft }: { pack: Pack; aircraft: Parameters<typeof FitsPicker>[0]['aircraft'] }) {
  const logbook = useLogbook();
  const [problem, setProblem] = useState('');
  const attempt = (action: () => Promise<unknown>) => {
    setProblem('');
    action().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };
  const spec = specLabel(pack);
  const retired = pack.chargeState === 'retired';

  return (
    <Screen title={`Pack ${pack.number}`} kicker={spec || 'Cells and capacity not set.'}>
      <div class={styles.summary}>
        <StateChip state={pack.chargeState} />
        <span class={styles.facts}>
          {cyclesLabel(pack.cycles)} · {ageLabel(pack.ageDays)}
        </span>
      </div>

      {!retired && pack.crashChecks > 0 && (
        <section class={styles.group} aria-labelledby="crash-check">
          <h2 id="crash-check" class={styles.heading}>
            Crash check
          </h2>
          <p class={styles.crash}>{crashCheckLabel(pack.crashChecks)}</p>
          <p class={styles.hint}>This pack was in a crash. Look it over, then clear the check, or retire it below.</p>
          <div class={styles.actions}>
            <button type="button" class={styles.secondary} onClick={() => attempt(() => logbook.clearPackCrashCheck(pack.number))}>
              Looks fine
            </button>
          </div>
        </section>
      )}

      {!retired && pack.hint && (
        <section class={styles.group} aria-labelledby="retire-hint">
          <h2 id="retire-hint" class={styles.heading}>
            Retire?
          </h2>
          {pack.hint === 'flagged' ? (
            <>
              <p class={styles.healthLine}>Flagged {pack.flag}</p>
              <p class={styles.hint}>Add an OK again note below if it checks out, or retire it.</p>
            </>
          ) : (
            <>
              <p class={styles.healthLine}>{cyclesLabel(pack.cycles)}</p>
              <p class={styles.hint}>This pack has had a long life. Retire it, or keep flying and be asked again in 50 cycles.</p>
              <div class={styles.actions}>
                <button type="button" class={styles.secondary} onClick={() => attempt(() => logbook.keepFlying(pack.number))}>
                  Keep flying
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {!retired && pack.reminder && (
        <p class={styles.hint}>
          {pack.reminder === 'charged' ? 'Charged 3+ days. Store it, or fly it.' : 'Used 7+ days. Charge it or store it.'}
        </p>
      )}

      {!retired && (
        <section class={styles.group} aria-label="Charge state">
          <h2 class={styles.heading}>Move to</h2>
          <MoveButtons pack={pack} attempt={attempt} />
        </section>
      )}

      <PackNotes number={pack.number} />

      <section class={styles.group} aria-label="Cells, capacity and cycles">
        <h2 class={styles.heading}>Cells, capacity and cycles</h2>
        <SpecForm key={`${pack.cells}-${pack.capacity}-${pack.cycles}`} pack={pack} attempt={attempt} />
      </section>

      <section class={styles.group} aria-label="Fits">
        <h2 class={styles.heading}>Fits</h2>
        <FitsPicker
          aircraft={aircraft}
          value={pack.fits}
          onChange={(next) => attempt(() => logbook.setPackFits(pack.number, next))}
        />
      </section>

      <DeleteSection pack={pack} attempt={attempt} />
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </Screen>
  );
}

function MoveButtons({ pack, attempt }: { pack: Pack; attempt(action: () => Promise<unknown>): void }) {
  const logbook = useLogbook();
  const [retiring, setRetiring] = useState(false);
  return (
    <>
      <div class={styles.actions}>
        {CHARGE_STATES.filter((s) => s !== pack.chargeState && s !== 'retired').map((state: ChargeState) => (
          <button
            key={state}
            type="button"
            class={styles.secondary}
            onClick={() => attempt(() => logbook.setPackState(pack.number, state))}
          >
            {STATE_LABELS[state]}
          </button>
        ))}
        {!retiring && (
          <button type="button" class={styles.warn} onClick={() => setRetiring(true)}>
            Retire
          </button>
        )}
      </div>
      {retiring && (
        <div class={styles.confirm} role="group" aria-label="Confirm retire">
          <p>Retire pack {pack.number}? A retired pack never flies again and can't be brought back.</p>
          <div class={styles.actions}>
            <button
              type="button"
              class={styles.warn}
              onClick={() => attempt(() => logbook.setPackState(pack.number, 'retired'))}
            >
              Retire pack {pack.number}
            </button>
            <button type="button" class={styles.secondary} onClick={() => setRetiring(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function SpecForm({ pack, attempt }: { pack: Pack; attempt(action: () => Promise<unknown>): void }) {
  const logbook = useLogbook();
  const [cells, setCells] = useState(pack.cells ? String(pack.cells) : '');
  const [capacity, setCapacity] = useState(pack.capacity ? String(pack.capacity) : '');
  const [cycles, setCycles] = useState(String(pack.cycles));
  useUnsavedInput([cells, capacity, cycles]); // saving leaves the page
  const submit = (event: Event) => {
    event.preventDefault();
    attempt(async () => {
      await logbook.editPack(pack.number, {
        cells: cells ? Number(cells) : null,
        capacity: capacity.trim() ? Number(capacity) : null,
        // a blank field is refused rather than read as 0
        cycles: cycles.trim() ? Number(cycles) : NaN,
      });
      returnTo('packs');
    });
  };
  return (
    <form class={styles.form} onSubmit={submit}>
      <label class={styles.field}>
        <span class={styles.label}>Cells</span>
        <select class={styles.input} value={cells} onChange={(e) => setCells(e.currentTarget.value)}>
          <option value="">Not set</option>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n}S
            </option>
          ))}
        </select>
      </label>
      <label class={styles.field}>
        <span class={styles.label}>Capacity in mAh</span>
        <input
          class={styles.input}
          inputMode="numeric"
          pattern="[0-9]*"
          autocomplete="off"
          value={capacity}
          onInput={(e) => setCapacity(e.currentTarget.value)}
        />
      </label>
      <label class={styles.field}>
        <span class={styles.label}>Cycles</span>
        <input
          class={styles.input}
          inputMode="numeric"
          pattern="[0-9]*"
          autocomplete="off"
          value={cycles}
          onInput={(e) => setCycles(e.currentTarget.value)}
        />
      </label>
      <div class={styles.actions}>
        <button type="submit" class={styles.primary}>
          Save
        </button>
      </div>
    </form>
  );
}

function DeleteSection({ pack, attempt }: { pack: Pack; attempt(action: () => Promise<unknown>): void }) {
  const logbook = useLogbook();
  const [confirming, setConfirming] = useState(false);
  return (
    <section class={styles.manage} aria-label="Delete">
      {!pack.deletable && <p class={styles.hint}>It has flights, so it can only be retired.</p>}
      {pack.deletable && !confirming && (
        <button type="button" class={styles.warn} onClick={() => setConfirming(true)}>
          Delete
        </button>
      )}
      {pack.deletable && confirming && (
        <div class={styles.confirm} role="group" aria-label="Confirm delete">
          <p>Delete pack {pack.number}? This can't be undone, and its number is never used again.</p>
          <div class={styles.actions}>
            <button
              type="button"
              class={styles.warn}
              onClick={() =>
                attempt(async () => {
                  await logbook.deletePack(pack.number);
                  returnTo('packs');
                })
              }
            >
              Delete pack {pack.number}
            </button>
            <button type="button" class={styles.secondary} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
