import { useEffect, useState } from 'preact/hooks';
import { useLogbook } from '../logbook-context';
import { useQuery } from '../use-query';
import { getPosition, locationAllowed } from './use-field';
import styles from './Field.module.css';

/**
 * Pick a saved spot (the nearest is marked when location is allowed) or save a new one: that starts a
 * Recreational session. No other fields.
 */
export function SessionSetup() {
  const logbook = useLogbook();
  const spots = useQuery((l) => l.spots());
  const resume = useQuery((l) => l.resumeOffer());
  const [nearest, setNearest] = useState<number | undefined>();
  const [looked, setLooked] = useState<'idle' | 'looking' | 'none'>('idle');
  const [problem, setProblem] = useState('');
  const attempt = (action: () => Promise<unknown>) => {
    setProblem('');
    action().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };

  const findNearest = async () => {
    setLooked('looking');
    const position = await getPosition();
    const spot = position ? await logbook.nearestSpot(position.lat, position.lon) : undefined;
    setNearest(spot?.id);
    setLooked(spot ? 'idle' : 'none');
  };
  // location already allowed: no prompt, no button press
  useEffect(() => {
    let live = true;
    void locationAllowed().then((ok) => ok && live && void findNearest());
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (spots === undefined) return null;
  const canLocate = spots.some((s) => s.lat !== undefined);
  const start = (spotId: number) => attempt(() => logbook.startSession({ spotId }));

  return (
    <section class={styles.setup} aria-label="Session setup">
      <h2 class={styles.heading}>Where are you flying?</h2>
      <p class={styles.hint}>Recreational session</p>
      {resume && (
        <button type="button" class={`${styles.spot} ${styles.resume}`} onClick={() => attempt(() => logbook.resumeSession())}>
          Resume {resume.spot.name} session
        </button>
      )}
      {spots.length > 0 && (
        <ul class={styles.spotList}>
          {[...spots].sort((a, b) => Number(b.id === nearest) - Number(a.id === nearest)).map((spot) => (
            <li key={spot.id}>
              <button type="button" class={styles.spot} onClick={() => start(spot.id)}>
                <span>{spot.name}</span>
                {spot.id === nearest && <span class={styles.nearest}>Nearest</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {canLocate && (
        <button type="button" class={styles.secondary} onClick={() => void findNearest()} disabled={looked === 'looking'}>
          {looked === 'looking' ? 'Finding you...' : 'Find the nearest spot'}
        </button>
      )}
      {looked === 'none' && <p class={styles.hint}>No saved spot is near you, or location is off.</p>}
      <NewSpot first={spots.length === 0} onSave={(input) => attempt(async () => start(await logbook.addSpot(input)))} />
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </section>
  );
}

function NewSpot({ first, onSave }: { first: boolean; onSave(spot: { name: string; lat?: number; lon?: number }): void }) {
  const [name, setName] = useState('');
  const [here, setHere] = useState(true);
  const [busy, setBusy] = useState(false);
  const submit = async (event: Event) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    const position = here ? await getPosition() : null;
    setBusy(false);
    onSave({ name, ...(position && { lat: position.lat, lon: position.lon }) });
  };
  return (
    <form class={styles.form} onSubmit={(e) => void submit(e)} aria-label="New spot">
      <h3 class={styles.subheading}>{first ? 'Save your first spot' : 'A new spot'}</h3>
      <label class={styles.field}>
        <span class={styles.label}>Spot name</span>
        <input class={styles.input} value={name} required autocomplete="off" onInput={(e) => setName(e.currentTarget.value)} />
      </label>
      <label class={styles.crashTick}>
        <input type="checkbox" checked={here} onChange={(e) => setHere(e.currentTarget.checked)} />
        <span>Remember where this is</span>
      </label>
      <button type="submit" class={styles.primary} disabled={busy}>
        Save spot and start session
      </button>
    </form>
  );
}
