import { useState } from 'preact/hooks';
import type { FlightMode, FlightView, SessionPage, WeatherCheckView, WeatherPicks } from '../../logbook';
import { Sheet } from '../field/Sheet';
import { atLocalTime, hasPicks, localHHMM, WeatherPicker } from '../field/weather';
import { useLogbook } from '../logbook-context';
import { clockTime } from '../field/use-field';
import { useQuery } from '../use-query';
import field from '../field/Field.module.css';
import { ConfirmSheet } from './ConfirmSheet';
import { errorText, flightsLabel, MODE_LABELS } from './format';

const NEW_SPOT = 'new';

/** Edit a session's spot, mode and Part 107 details. */
export function SessionEditSheet({ page, onClose }: { page: SessionPage; onClose(): void }) {
  const logbook = useLogbook();
  const spots = useQuery((l) => l.spots());
  const [spot, setSpot] = useState(String(page.spot.id));
  const [newSpot, setNewSpot] = useState('');
  const [mode, setMode] = useState<FlightMode>(page.mode);
  const [authorization, setAuthorization] = useState(page.authorization ?? '');
  const [purpose, setPurpose] = useState(page.purpose ?? '');
  const [problem, setProblem] = useState('');
  if (!spots) return null;

  const save = () => {
    setProblem('');
    const run = async () => {
      const spotId = spot === NEW_SPOT ? await logbook.addSpot({ name: newSpot }) : Number(spot);
      await logbook.editSession(page.id, {
        spotId,
        mode,
        ...(mode === 'part107' ? { authorization: authorization.trim(), purpose: purpose.trim() } : {}),
      });
    };
    run().then(onClose, (error: unknown) => setProblem(errorText(error)));
  };

  return (
    <Sheet title="Edit session" onClose={onClose}>
      <form
        class={field.form}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <label class={field.field}>
          <span class={field.label}>Spot</span>
          <select class={field.input} value={spot} onChange={(e) => setSpot(e.currentTarget.value)}>
            {spots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={NEW_SPOT}>A new spot…</option>
          </select>
        </label>
        {spot === NEW_SPOT && (
          <label class={field.field}>
            <span class={field.label}>New spot name</span>
            <input class={field.input} type="text" value={newSpot} required onInput={(e) => setNewSpot(e.currentTarget.value)} />
          </label>
        )}
        <fieldset class={field.modeChoice}>
          <legend class={field.label}>Mode</legend>
          <div class={field.modePills}>
            {(['recreational', 'part107'] as const).map((m) => (
              <label key={m} class={field.modePill}>
                <input type="radio" name="session-mode" checked={mode === m} onChange={() => setMode(m)} />
                <span>{MODE_LABELS[m]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {mode === 'part107' && (
          <>
            <label class={field.field}>
              <span class={field.label}>Authorization</span>
              <input class={field.input} type="text" value={authorization} onInput={(e) => setAuthorization(e.currentTarget.value)} />
            </label>
            <label class={field.field}>
              <span class={field.label}>Purpose</span>
              <input class={field.input} type="text" value={purpose} onInput={(e) => setPurpose(e.currentTarget.value)} />
            </label>
          </>
        )}
        {mode === 'recreational' && page.mode === 'part107' && (
          <p class={field.hint}>Switching to Recreational drops this session's Part 107 details and its flights' accident answers.</p>
        )}
        <p class={field.problem} role="alert">
          {problem}
        </p>
        <div class={field.actions}>
          <button type="submit" class={field.primary}>
            Save
          </button>
          <button type="button" class={field.secondary} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Add a weather check to the session, or edit or delete one. */
export function WeatherSheet({ page, check, onClose }: { page: SessionPage; check?: WeatherCheckView; onClose(): void }) {
  const logbook = useLogbook();
  const [picks, setPicks] = useState<WeatherPicks>(check ?? {});
  const [time, setTime] = useState(localHHMM(new Date(check?.at ?? page.endedAt ?? page.startedAt)));
  const [problem, setProblem] = useState('');
  const day = new Date(check?.at ?? page.startedAt);
  const save = () => {
    setProblem('');
    if (!hasPicks(picks)) return setProblem('Pick at least one thing');
    const at = atLocalTime(day, time);
    const run = check ? logbook.editWeatherCheck(check.id, picks, at) : logbook.addSessionWeather(page.id, picks, at);
    run.then(onClose, (error: unknown) => setProblem(errorText(error)));
  };
  return (
    <Sheet title={check ? 'Edit weather check' : 'Add weather check'} onClose={onClose}>
      <WeatherPicker picks={picks} onChange={setPicks} time={time} onTime={setTime} />
      <p class={field.problem} role="alert">
        {problem}
      </p>
      <div class={field.actions}>
        <button type="button" class={field.primary} onClick={save}>
          Save
        </button>
        {check && (
          <button type="button" class={field.stopButton} onClick={() => logbook.deleteWeatherCheck(check.id).then(onClose, (e: unknown) => setProblem(errorText(e)))}>
            Delete check
          </button>
        )}
        <button type="button" class={field.secondary} onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

/** Pick a same-day session, see what the merge drops, then confirm. The earlier session wins. */
export function MergeSheet({ page, onClose, onMerged }: { page: SessionPage; onClose(): void; onMerged(keepId: number): void }) {
  const logbook = useLogbook();
  const [other, setOther] = useState<number | undefined>(page.mergeWith.length === 1 ? page.mergeWith[0].id : undefined);
  const preview = useQuery((l) => (other === undefined ? Promise.resolve(undefined) : l.mergePreview(page.id, other).catch(() => undefined)),[other, page.id]);
  if (other !== undefined && preview) {
    const lines = [
      `The earlier session keeps its spot, mode, details and preflight check. ${flightsLabel(preview.flights)} and ${preview.weatherChecks} weather ${preview.weatherChecks === 1 ? 'check' : 'checks'} move over.`,
      ...(preview.dropped.length ? ['Dropped:', ...preview.dropped] : ['Nothing is dropped.']),
    ];
    return (
      <ConfirmSheet
        title="Merge sessions"
        lines={lines}
        confirm="Merge"
        keep="Cancel"
        onConfirm={() => logbook.mergeSessions(page.id, other).then((r) => onMerged(r.keepId))}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet title="Merge with…" onClose={onClose}>
      {page.mergeWith.length === 0 && <p class={field.sheetLine}>No other finished session on this day.</p>}
      <ul class={field.pickList}>
        {page.mergeWith.map((m) => (
          <li key={m.id}>
            <button type="button" class={field.pick} onClick={() => setOther(m.id)}>
              <span>
                {clockTime(m.startedAt)} · {m.spotName}
              </span>
              <span class={field.pickHint}>{flightsLabel(m.flights)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** Pick the flight the new session starts at. The first flight can't be it. */
export function SplitSheet({ page, onClose, onSplit }: { page: SessionPage; onClose(): void; onSplit(newId: number): void }) {
  const logbook = useLogbook();
  const [at, setAt] = useState<FlightView | undefined>();
  if (at) {
    const moving = page.flights.filter((f) => f.startedAt >= at.startedAt).length;
    return (
      <ConfirmSheet
        title="Split session"
        lines={[
          `A new session starts at ${clockTime(at.startedAt)} with ${flightsLabel(moving)}, at the same spot and mode.`,
          'The preflight check and Part 107 details stay with this session.',
        ]}
        confirm="Split"
        keep="Cancel"
        onConfirm={() => logbook.splitSession(page.id, at.id).then(onSplit)}
        onClose={onClose}
      />
    );
  }
  return (
    <Sheet title="Split at which flight?" onClose={onClose}>
      <p class={field.sheetLine}>That flight and the ones after it move to a new session.</p>
      <ul class={field.pickList}>
        {page.flights.slice(1).map((f) => (
          <li key={f.id}>
            <button type="button" class={field.pick} onClick={() => setAt(f)}>
              <span>
                {clockTime(f.startedAt)} · {f.aircraft.name}
              </span>
              <span class={field.pickHint}>Pack {f.pack.number}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
