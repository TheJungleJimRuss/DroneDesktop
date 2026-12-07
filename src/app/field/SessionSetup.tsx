import { useEffect, useState } from 'preact/hooks';
import { useLogbook } from '../logbook-context';
import { useUnsavedInput } from '../sync/holds';
import { useQuery } from '../use-query';
import type { FlightMode, WeatherPicks } from '../../logbook';
import { getPosition, locationAllowed } from './use-field';
import { WeatherPicker, hasPicks, localHHMM, atLocalTime } from './weather';
import styles from './Field.module.css';

/**
 * Pick a saved spot (the nearest is marked when location is allowed) or save a new one: that starts a
 * session. Recreational (the default) has no other fields and an optional, collapsed weather check; Part 107
 * adds airspace authorization, purpose or client, and a skippable weather check.
 */
export function SessionSetup() {
  const logbook = useLogbook();
  const spots = useQuery((l) => l.spots());
  const resume = useQuery((l) => l.resumeOffer());
  const [nearest, setNearest] = useState<number | undefined>();
  const [looked, setLooked] = useState<'idle' | 'looking' | 'none'>('idle');
  const [problem, setProblem] = useState('');
  const [mode, setMode] = useState<FlightMode>('recreational');
  const [authorization, setAuthorization] = useState('');
  const [purpose, setPurpose] = useState('');
  const [picks, setPicks] = useState<WeatherPicks>({});
  const [time, setTime] = useState(() => localHHMM(logbook.clock.now()));
  useUnsavedInput([mode, authorization, purpose, picks, time]); // starting a session leaves the setup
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
  const start = (spotId: number) =>
    attempt(() =>
      logbook.startSession({
        spotId,
        mode,
        authorization,
        purpose,
        ...(hasPicks(picks) && { weather: picks }),
        ...(hasPicks(picks) && { weatherAt: atLocalTime(logbook.clock.now(), time) }),
      }),
    );

  return (
    <section class={styles.setup} aria-label="Session setup">
      <h2 class={styles.heading}>Where are you flying?</h2>
      {resume && (
        <button type="button" class={`${styles.spot} ${styles.resume}`} onClick={() => attempt(() => logbook.resumeSession())}>
          Resume {resume.spot.name} session
        </button>
      )}
      <fieldset class={styles.modeChoice}>
        <legend class={styles.label}>Flying as</legend>
        <div class={styles.modePills}>
          <label class={styles.modePill}>
            <input type="radio" name="mode" checked={mode === 'recreational'} onChange={() => setMode('recreational')} />
            <span>Recreational</span>
          </label>
          <label class={styles.modePill}>
            <input type="radio" name="mode" checked={mode === 'part107'} onChange={() => setMode('part107')} />
            <span>Part 107</span>
          </label>
        </div>
      </fieldset>
      {mode === 'recreational' && <p class={styles.hint}>Recreational session</p>}
      {mode === 'part107' && (
        <div class={styles.details}>
          <label class={styles.field}>
            <span class={styles.label}>
              Airspace / LAANC authorization <span class={styles.optional}>(optional)</span>
            </span>
            <input class={styles.input} value={authorization} autocomplete="off" onInput={(e) => setAuthorization(e.currentTarget.value)} />
          </label>
          <label class={styles.field}>
            <span class={styles.label}>
              Purpose or client <span class={styles.optional}>(optional)</span>
            </span>
            <input class={styles.input} value={purpose} autocomplete="off" onInput={(e) => setPurpose(e.currentTarget.value)} />
          </label>
        </div>
      )}
      {mode === 'part107' ? (
        <fieldset class={styles.weatherBox}>
          <legend class={styles.label}>Weather check</legend>
          <p class={styles.hint}>Skip it if you like; you can add it from Fly.</p>
          <WeatherPicker picks={picks} onChange={setPicks} time={time} onTime={setTime} />
        </fieldset>
      ) : (
        <details class={styles.weatherBox}>
          <summary class={styles.weatherSummary}>Weather (optional)</summary>
          <WeatherPicker picks={picks} onChange={setPicks} time={time} onTime={setTime} />
        </details>
      )}
      {spots.length > 0 && (
        <ul class={styles.spotList}>
          {[...spots].sort((a, b) => Number(b.id === nearest) - Number(a.id === nearest)).map((spot) => (
            <li key={spot.id}>
              <button type="button" class={styles.spot} onClick={() => start(spot.id)}>
                <span>{spot.name}</span>
                {spot.id === nearest && <span class={styles.nearest}>Nearest</span>}
              </button>
              {spot.metar && (
                <a class={styles.metarLink} href={`https://aviationweather.gov/data/metar/?ids=${encodeURIComponent(spot.metar)}`} target="_blank" rel="noopener">
                  METAR for {spot.metar} on aviationweather.gov
                </a>
              )}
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
  useUnsavedInput([name, here]);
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
