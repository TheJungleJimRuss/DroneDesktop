import { useState } from 'preact/hooks';
import { useLogbook } from '../logbook-context';
import { hrefFor, returnTo } from '../router';
import { useHoldSync } from '../sync/holds';
import { useQuery } from '../use-query';
import { BackToMore } from './BackLink';
import { Screen } from './Screen';
import styles from './Spots.module.css';

const toSpots = () => returnTo('more', 'spots');

/** `#/more/spots[/<id>]`: the Spots page and a spot's edit form. */
export function SpotPages({ rest: [rawId] }: { rest: string[] }) {
  const id = Number(rawId);
  if (Number.isSafeInteger(id) && id > 0) return <EditSpot id={id} />;
  return <SpotsPage />;
}

/** More › Spots: saved spots A-Z; tap one to edit it. */
function SpotsPage() {
  const spots = useQuery((l) => l.spotList());
  return (
    <Screen title="Spots" kicker="Where you fly from.">
      <BackToMore />
      {spots?.length === 0 && <p class={styles.hint}>No spots yet. Save one when you start a session on Fly.</p>}
      <ul class={styles.list}>
        {spots?.map((spot) => (
          <li key={spot.id}>
            <a class={styles.row} href={hrefFor('more', 'spots', String(spot.id))}>
              <span>{spot.name}</span>
              <small>{[spot.metar, spot.fria && 'FRIA'].filter(Boolean).join(' · ')}</small>
            </a>
          </li>
        ))}
      </ul>
    </Screen>
  );
}

function EditSpot({ id }: { id: number }) {
  const logbook = useLogbook();
  const item = useQuery((l) => l.spotList().then((list) => list.find((s) => s.id === id) ?? null), [id]);
  const [name, setName] = useState<string>();
  const [metar, setMetar] = useState<string>();
  const [fria, setFria] = useState<boolean>();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState('');
  // each stays undefined until typed in
  useHoldSync(
    !!item &&
      ((name !== undefined && name !== item.name) || (metar !== undefined && metar !== (item.metar ?? '')) || (fria !== undefined && fria !== (item.fria === true))),
  );
  if (item === undefined) return null;
  if (item === null) return <Screen title="Spot" kicker="That spot is gone." />;

  const attempt = (action: () => Promise<void>) => {
    setProblem('');
    action().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };
  const save = (event: Event) => {
    event.preventDefault();
    attempt(async () => {
      await logbook.updateSpot(id, { name: name ?? item.name, metar: metar ?? item.metar ?? '', fria: fria ?? item.fria === true });
      toSpots();
    });
  };

  return (
    <Screen title="Edit spot" kicker={item.sessionCount > 0 ? `${item.sessionCount} session${item.sessionCount === 1 ? '' : 's'} flown here.` : 'No sessions yet.'}>
      <form class={styles.form} onSubmit={save}>
        <label class={styles.field}>
          <span class={styles.label}>Name</span>
          <input class={styles.input} value={name ?? item.name} required autocomplete="off" onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <label class={styles.field}>
          <span class={styles.label}>
            METAR station <span class={styles.optional}>(optional, like KAUS)</span>
          </span>
          <input
            class={styles.input}
            value={metar ?? item.metar ?? ''}
            maxLength={4}
            autocomplete="off"
            autocapitalize="characters"
            onInput={(e) => setMetar(e.currentTarget.value)}
          />
        </label>
        <label class={styles.tick}>
          <input type="checkbox" checked={fria ?? item.fria === true} onChange={(e) => setFria(e.currentTarget.checked)} />
          <span>This spot is a FRIA (FAA-recognized identification area)</span>
        </label>
        <div class={styles.actions}>
          <button type="submit" class={styles.primary}>
            Save spot
          </button>
          <button type="button" class={styles.secondary} onClick={toSpots}>
            Cancel
          </button>
        </div>
      </form>
      <section class={styles.manage} aria-label="Delete">
        {item.deletable && !confirming && (
          <button type="button" class={styles.warn} onClick={() => setConfirming(true)}>
            Delete
          </button>
        )}
        {!item.deletable && <p class={styles.hint}>Flights were flown here, so it can only be edited.</p>}
        {confirming && (
          <div class={styles.confirm} role="group" aria-label="Confirm delete">
            <p>Delete {item.name}? This can't be undone.</p>
            <div class={styles.actions}>
              <button
                type="button"
                class={styles.warn}
                onClick={() =>
                  attempt(async () => {
                    await logbook.deleteSpot(id);
                    toSpots();
                  })
                }
              >
                Delete {item.name}
              </button>
              <button type="button" class={styles.secondary} onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </div>
          </div>
        )}
      </section>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </Screen>
  );
}
