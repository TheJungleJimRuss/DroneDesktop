import { useState } from 'preact/hooks';
import type { ChargeState, FlightEdit, FlightMode, FlightView } from '../../logbook';
import { Sheet } from '../field/Sheet';
import { atLocalTime, localHHMM } from '../field/weather';
import { useLogbook } from '../logbook-context';
import { STATE_LABELS } from '../packs/labels';
import { useQuery } from '../use-query';
import field from '../field/Field.module.css';
import { errorText } from './format';

/** What the form does: add a flight to a session, edit one, or fix a Stop missed one. */
export type FlightFormKind =
  | { kind: 'add'; sessionId: number; mode: FlightMode; /** ISO time of the session's start: the flight is on that day. */ day: string }
  | { kind: 'edit'; flight: FlightView }
  | { kind: 'fix'; flight: FlightView };

const START_STATES: ChargeState[] = ['charged', 'used', 'storage'];

/** One sheet for Add flight, Edit and Fix. End time or duration, never both. */
export function FlightForm({ form, onClose }: { form: FlightFormKind; onClose(): void }) {
  const logbook = useLogbook();
  const flight = form.kind === 'add' ? undefined : form.flight;
  const fixing = form.kind === 'fix';
  const adding = form.kind === 'add';
  const mode: FlightMode = form.kind === 'add' ? form.mode : form.flight.mode;
  const day = form.kind === 'add' ? new Date(form.day) : new Date(form.flight.startedAt);

  const gear = useQuery((l) => l.aircraftGearList().then((list) => list.aircraft.flatMap((g) => g.items)));
  const packs = useQuery((l) => l.packList().then((list) => [...list.charged, ...list.used, ...list.storage, ...list.retired]));

  const initialStart = flight ? localHHMM(new Date(flight.startedAt)) : '';
  const initialEnd = flight?.endedAt ? localHHMM(new Date(flight.endedAt)) : '';
  const [aircraftId, setAircraftId] = useState<number | undefined>(flight?.aircraft.id);
  const [packId, setPackId] = useState<number | undefined>(flight?.pack.number);
  const [start, setStart] = useState(initialStart);
  const [how, setHow] = useState<'end' | 'duration'>('end');
  const [end, setEnd] = useState(initialEnd);
  const [minutes, setMinutes] = useState('');
  const [crash, setCrash] = useState(flight?.crash ?? false);
  const [accident, setAccident] = useState<boolean | undefined>(undefined);
  const [note, setNote] = useState(flight?.note ?? '');
  const [startedOn, setStartedOn] = useState<ChargeState>(flight?.startedOn ?? 'charged');
  const [problem, setProblem] = useState('');

  if (!gear || !packs) return null;
  const aircraftChoices = gear.filter((a) => !a.retired || a.id === flight?.aircraft.id);
  const packChoices = packs.filter((p) => p.chargeState !== 'retired' || p.number === flight?.pack.number);
  const chosenAircraft = aircraftId ?? (adding ? aircraftChoices[0]?.id : undefined);
  const chosenPack = packId ?? (adding ? packChoices[0]?.number : undefined);
  const asked = accident ?? flight?.accident ?? false;
  const title = adding ? 'Add flight' : fixing ? 'Fix flight' : 'Edit flight';

  const save = () => {
    setProblem('');
    const run = async () => {
      const finish: Pick<FlightEdit, 'endedAt' | 'durationSeconds'> = {};
      const mustFinish = adding || fixing;
      if (how === 'duration') {
        const value = Number(minutes);
        if (minutes.trim() !== '' && (!Number.isFinite(value) || value <= 0)) throw new Error('Give the duration in minutes, like 6 or 6.5');
        if (minutes.trim() !== '') finish.durationSeconds = Math.round(value * 60);
      } else if (end && (mustFinish || end !== initialEnd)) {
        finish.endedAt = atLocalTime(day, end);
      }
      if (mustFinish && finish.endedAt === undefined && finish.durationSeconds === undefined) throw new Error('Give an end time or a duration');
      const reportable = mode === 'part107' && crash;
      const answer = reportable && (accident !== undefined || adding || fixing) ? asked : undefined;

      if (form.kind === 'add') {
        if (chosenAircraft === undefined || chosenPack === undefined) throw new Error('Pick an aircraft and a pack');
        if (!start) throw new Error('Give a start time');
        await logbook.addFlight({
          sessionId: form.sessionId,
          aircraftId: chosenAircraft,
          packId: chosenPack,
          startedAt: atLocalTime(day, start),
          ...finish,
          crash,
          note: note.trim(),
          startedOn,
          ...(answer === undefined ? {} : { accident: answer }),
        });
      } else if (form.kind === 'fix') {
        await logbook.fixStopMissed(form.flight.id, { ...finish, crash, note: note.trim(), ...(answer === undefined ? {} : { accident: answer }) });
      } else {
        const f = form.flight;
        const edit: FlightEdit = {};
        if (chosenAircraft !== undefined && chosenAircraft !== f.aircraft.id) edit.aircraftId = chosenAircraft;
        if (chosenPack !== undefined && chosenPack !== f.pack.number) edit.packId = chosenPack;
        if (start && start !== initialStart) edit.startedAt = atLocalTime(day, start);
        Object.assign(edit, finish);
        if (crash !== f.crash) edit.crash = crash;
        if (note.trim() !== f.note) edit.note = note.trim();
        if (startedOn !== f.startedOn) edit.startedOn = startedOn;
        if (answer !== undefined && accident !== undefined) edit.accident = answer;
        await logbook.editFlight(f.id, edit);
      }
    };
    run().then(onClose, (error: unknown) => setProblem(errorText(error)));
  };

  return (
    <Sheet title={title} onClose={onClose}>
      {fixing && <p class={field.sheetLine}>This flight was left running. Say when it ended, or how long it lasted.</p>}
      <form
        class={field.form}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        {!fixing && (
          <>
            <label class={field.field}>
              <span class={field.label}>Aircraft</span>
              <select class={field.input} value={chosenAircraft} onChange={(e) => setAircraftId(Number(e.currentTarget.value))}>
                {aircraftChoices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label class={field.field}>
              <span class={field.label}>Pack</span>
              <select class={field.input} value={chosenPack} onChange={(e) => setPackId(Number(e.currentTarget.value))}>
                {packChoices.map((p) => (
                  <option key={p.number} value={p.number}>
                    Pack {p.number}
                  </option>
                ))}
              </select>
            </label>
            <label class={field.field}>
              <span class={field.label}>Started</span>
              <input class={field.input} type="time" value={start} required onInput={(e) => setStart(e.currentTarget.value)} />
            </label>
            <label class={field.field}>
              <span class={field.label}>Pack was</span>
              <select class={field.input} value={startedOn} onChange={(e) => setStartedOn(e.currentTarget.value as ChargeState)}>
                {START_STATES.map((s) => (
                  <option key={s} value={s}>
                    {STATE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <fieldset class={field.modeChoice}>
          <legend class={field.label}>{fixing ? 'It ended' : 'Ended'}</legend>
          <div class={field.modePills}>
            <label class={field.modePill}>
              <input type="radio" name="how" checked={how === 'end'} onChange={() => setHow('end')} />
              <span>End time</span>
            </label>
            <label class={field.modePill}>
              <input type="radio" name="how" checked={how === 'duration'} onChange={() => setHow('duration')} />
              <span>Duration</span>
            </label>
          </div>
        </fieldset>
        {how === 'end' ? (
          <label class={field.field}>
            <span class={field.label}>Ended at</span>
            <input class={field.input} type="time" value={end} onInput={(e) => setEnd(e.currentTarget.value)} />
          </label>
        ) : (
          <label class={field.field}>
            <span class={field.label}>Minutes</span>
            <input class={field.input} type="number" inputMode="decimal" min="0" step="any" value={minutes} onInput={(e) => setMinutes(e.currentTarget.value)} />
          </label>
        )}
        <label class={field.crashTick}>
          <input type="checkbox" checked={crash} onChange={(e) => setCrash(e.currentTarget.checked)} />
          <span>Crash</span>
        </label>
        {crash && mode === 'part107' && (
          <label class={field.crashTick}>
            <input type="checkbox" checked={asked} onChange={(e) => setAccident(e.currentTarget.checked)} />
            <span>Anyone hurt, or over $500 damage to other property?</span>
          </label>
        )}
        <label class={field.field}>
          <span class={field.label}>
            Note <span class={field.optional}>(optional)</span>
          </span>
          <input class={field.input} type="text" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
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
