import { useEffect, useRef, useState } from 'preact/hooks';
import type { AircraftRow, FieldState, FlightMode, FlightView, PackFlag, PickerPack, SessionView } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { StateChip } from '../packs/StateChip';
import { specLabel } from '../packs/labels';
import { crashCheckLabel } from '../today/labels';
import { FlightForm } from '../flights/FlightForm';
import { AccidentAnswer } from './AccidentAnswer';
import { PreflightSheet } from './PreflightSheet';
import { Sheet, SheetCloseButton } from './Sheet';
import { SessionWeather } from './SessionWeather';
import { StopSheet } from './StopSheet';
import { PapersButton, RegistrationMarks } from '../papers/StartMarks';
import { clockTime, formatTimer, useElapsed } from './use-field';
import styles from './Field.module.css';

type Open = 'stop' | 'end' | 'checklist' | 'add' | undefined;

/**
 * Fly while a session runs: the arch, Start or Stop, this session's flights, and End. With `beside`
 * (desktop Fly) the flights and Add a flight sit in a column beside the console.
 */
export function FlySession({
  session,
  flight,
  flights,
  beside = false,
}: { session: SessionView; beside?: boolean } & Pick<FieldState, 'flight' | 'flights'>) {
  const logbook = useLogbook();
  const [open, setOpen] = useState<Open>();
  /** Set when the session's first Start opened the checklist: what "Done · Start" and "Start anyway" run. */
  const [gatedStart, setGatedStart] = useState<(() => Promise<unknown>) | undefined>();
  const closeChecklist = () => {
    setOpen(undefined);
    setGatedStart(undefined);
  };
  const [problem, setProblem] = useState('');
  const attempt = (action: () => Promise<unknown>) => {
    setProblem('');
    action().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };
  // Start and Stop are different buttons: Stop crossfades from Start's colours only when it replaces Start here,
  // not when Fly opens on a running flight
  const flying = useRef(flight !== undefined);
  const justStarted = flight !== undefined && !flying.current;
  useEffect(() => {
    flying.current = flight !== undefined;
  });
  const console_ = (
    <>
      {flight ? (
        <Running flight={flight} mode={session.mode} fromStart={justStarted} onStop={() => setOpen('stop')} attempt={attempt} />
      ) : (
        <Ready
          session={session}
          attempt={attempt}
          gate={(start) => {
            setGatedStart(() => start);
            setOpen('checklist');
          }}
        />
      )}
      <button type="button" class={styles.checklistChip} onClick={() => setOpen('checklist')}>
        {session.preflight ? `Checklist ${session.preflight.ticked}/${session.preflight.total}` : 'Checklist'}
      </button>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </>
  );
  const sessionFlights = (
    <>
      <FlightList flights={flights} />
      <button type="button" class={`${styles.secondary} ${styles.addFlight}`} onClick={() => setOpen('add')}>
        Add a flight
      </button>
    </>
  );
  const end = (
    <>
      <SessionWeather session={session} />
      <button type="button" class={styles.endButton} onClick={() => setOpen('end')}>
        End session
      </button>
    </>
  );
  return (
    <>
      {beside ? (
        <div class={styles.focus}>
          <div>
            {console_}
            {end}
          </div>
          <div class={styles.focusSide}>{sessionFlights}</div>
        </div>
      ) : (
        <>
          {console_}
          {sessionFlights}
          {end}
        </>
      )}
      {open === 'checklist' && <PreflightSheet sessionId={session.id} onStart={gatedStart} onClose={closeChecklist} />}
      {open === 'add' && (
        <FlightForm form={{ kind: 'add', sessionId: session.id, mode: session.mode, day: session.startedAt }} onClose={() => setOpen(undefined)} />
      )}
      {open === 'stop' && flight && <StopSheet flight={flight} onClose={() => setOpen(undefined)} />}
      {open === 'end' && flight && <StopSheet flight={flight} ending onClose={() => setOpen(undefined)} />}
      {open === 'end' && !flight && (
        <Sheet title="End session" onClose={() => setOpen(undefined)}>
          <p class={styles.sheetLine}>End your session at {session.spot.name}?</p>
          <div class={styles.actions}>
            <button type="button" class={styles.stopButton} onClick={() => attempt(() => logbook.endSession().then(() => setOpen(undefined)))}>
              End session
            </button>
            <SheetCloseButton class={styles.secondary}>Keep flying</SheetCloseButton>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** The striped sunset arch with the timer (or a ready word) inside it. */
function Arch({ children, label, recording = false }: { children: string; label: string; recording?: boolean }) {
  return (
    <div class={styles.archWrap}>
      <div class={styles.arch}>
        <p class={`${styles.timer} ${children.length > 5 ? styles.timerLong : ''}`} role="timer" aria-label={`${label} ${children}`}>
          {/* a recording dot in the pill's left padding: it pulses, the digits never move */}
          {recording && <span class={styles.recDot} aria-hidden="true" />}
          {/* Fraunces has no tabular figures, so each digit gets a fixed-width cell and the pill holds still */}
          {[...children].map((ch, i) => (/\d/.test(ch) ? <span key={i} class={styles.digit}>{ch}</span> : ch))}
        </p>
        <p class={styles.archLabel} aria-hidden="true">
          {label}
        </p>
      </div>
    </div>
  );
}

function Running({
  flight,
  mode,
  fromStart,
  onStop,
  attempt,
}: {
  flight: FlightView;
  mode: FlightMode;
  /** Start was just tapped: Stop first appears in Start's colours and crossfades (Field.module.css). */
  fromStart: boolean;
  onStop(): void;
  attempt(a: () => Promise<unknown>): void;
}) {
  const logbook = useLogbook();
  const seconds = useElapsed(flight.startedAt);
  const flag = useQuery((l) => l.pack(flight.pack.number).then((p) => p?.flag), [flight.pack.number]);
  return (
    <section aria-label="Running flight" class={styles.start}>
      <Arch label={`Flying · started ${clockTime(flight.startedAt)}`} recording>
        {formatTimer(seconds)}
      </Arch>
      {/* the same chip row as Ready, so Stop lands exactly where Start was */}
      <div class={styles.chips}>
        <div class={styles.chip}>
          <span class={styles.chipLabel}>Aircraft</span>
          <span class={styles.chipValue}>{flight.aircraft.name}</span>
        </div>
        <div class={styles.chip}>
          <span class={styles.chipLabel}>Pack</span>
          <span class={styles.chipValue}>Pack {flight.pack.number}</span>
        </div>
      </div>
      <Notes startedOn={flight.startedOn} flag={flag} fits={flight.fits} aircraftName={flight.aircraft.name} onFit={() => attempt(() => logbook.addPackFit(flight.pack.number, flight.aircraft.id))} />
      <button type="button" class={styles.stop} data-from-start={fromStart || undefined} onClick={onStop}>
        Stop
      </button>
      <PapersButton aircraftId={flight.aircraft.id} mode={mode} />
    </section>
  );
}

function Ready({
  session,
  attempt,
  gate,
}: {
  session: SessionView;
  attempt(a: () => Promise<unknown>): void;
  /** Opens the checklist; the session's first Start goes through it. */
  gate(start: () => Promise<unknown>): void;
}) {
  const logbook = useLogbook();
  const [aircraftId, setAircraftId] = useState<number | undefined>();
  const [packNumber, setPackNumber] = useState<number | undefined>();
  const [picking, setPicking] = useState<'aircraft' | 'pack' | undefined>();
  const suggestion = useQuery((l) => l.startSuggestion(aircraftId), [aircraftId]);
  const aircraftList = useQuery((l) => l.aircraftGearList().then((list) => list.aircraft.flatMap((g) => g.items)));
  if (!suggestion) return null;

  const aircraft = suggestion.aircraft;
  const pack = suggestion.packs.find((p) => p.number === packNumber) ?? suggestion.pack;
  const begin = async () => {
    if (!aircraft || !pack) return;
    await logbook.startFlight({ aircraftId: aircraft.id, packId: pack.number });
    setPackNumber(undefined);
  };
  // The first Start of a session runs the checklist; once it is let through, Start is one tap.
  const start = () =>
    aircraft &&
    pack &&
    (session.preflight?.passed
      ? attempt(begin)
      : gate(async () => {
          await logbook.passPreflight(session.id);
          await begin();
        }));

  return (
    <section aria-label="Start a flight" class={styles.start}>
      <Arch label={`${session.spot.name} · ${session.mode === 'part107' ? 'Part 107' : 'Recreational'}`}>Ready</Arch>
      <div class={styles.chips}>
        <button type="button" class={styles.chip} onClick={() => setPicking('aircraft')} disabled={!aircraft}>
          <span class={styles.chipLabel}>Aircraft</span>
          <span class={styles.chipValue}>{aircraft?.name ?? 'None'}</span>
        </button>
        <button type="button" class={styles.chip} onClick={() => setPicking('pack')} disabled={!aircraft}>
          <span class={styles.chipLabel}>Pack</span>
          <span class={styles.chipValue}>{pack ? `Pack ${pack.number}` : 'None'}</span>
        </button>
      </div>
      {aircraft && pack && (
        <Notes
          startedOn={pack.chargeState}
          flag={pack.flag}
          fits={pack.fit}
          aircraftName={aircraft.name}
          onFit={() => attempt(() => logbook.addPackFit(pack.number, aircraft.id))}
        />
      )}
      {aircraft && pack && <CrashMarks aircraft={aircraft} packNumber={pack.number} attempt={attempt} />}
      {aircraft && !pack && (
        <p class={styles.note}>
          No Charged or Used pack fits {aircraft.name}. Pick a pack above, or <a href={hrefFor('packs')}>charge one on the Packs tab</a>.
        </p>
      )}
      {!aircraft && (
        <p class={styles.note}>
          Every aircraft is retired. <a href={hrefFor('fly', 'new-aircraft')}>Add an aircraft</a> to fly.
        </p>
      )}
      <button type="button" class={styles.start_} onClick={start} disabled={!aircraft || !pack}>
        Start
      </button>
      <PapersButton aircraftId={aircraft?.id} mode={session.mode} />
      {aircraft && <RegistrationMarks aircraftId={aircraft.id} mode={session.mode} spotId={session.spot.id} />}
      {picking === 'aircraft' && aircraftList && (
        <AircraftPicker
          aircraft={aircraftList.filter((a) => !a.retired)}
          current={aircraft?.id}
          onPick={(id) => {
            setAircraftId(id);
            setPackNumber(undefined);
            setPicking(undefined);
          }}
          onClose={() => setPicking(undefined)}
        />
      )}
      {picking === 'pack' && aircraft && (
        <PackPicker
          packs={suggestion.packs}
          aircraft={aircraft}
          current={pack?.number}
          onPick={(n) => {
            setPackNumber(n);
            setPicking(undefined);
          }}
          onClose={() => setPicking(undefined)}
        />
      )}
    </section>
  );
}

/** Quiet marks at Start for an aircraft or pack that crashed and hasn't been looked at since. Never a block. */
function CrashMarks({ aircraft, packNumber, attempt }: { aircraft: AircraftRow; packNumber: number; attempt(a: () => Promise<unknown>): void }) {
  const logbook = useLogbook();
  const marks = useQuery((l) => l.crashMarks(aircraft.id, packNumber), [aircraft.id, packNumber]);
  if (!marks || (marks.aircraft === 0 && marks.pack === 0)) return null;
  return (
    <div class={styles.crashMarks}>
      {marks.aircraft > 0 && (
        <p class={styles.note}>
          {aircraft.name}: {crashCheckLabel(marks.aircraft)}.{' '}
          <button type="button" class={styles.linkButton} aria-label={`Checked, it's fine: ${aircraft.name}`} onClick={() => attempt(() => logbook.clearAircraftCrashCheck(aircraft.id))}>
            Checked, it's fine
          </button>
        </p>
      )}
      {marks.pack > 0 && (
        <p class={styles.note}>
          Pack {packNumber}: {crashCheckLabel(marks.pack)}.{' '}
          <button type="button" class={styles.linkButton} aria-label={`Looks fine: pack ${packNumber}`} onClick={() => attempt(() => logbook.clearPackCrashCheck(packNumber))}>
            Looks fine
          </button>
        </p>
      )}
    </div>
  );
}

/** Light warnings, never blocks: a flagged pack, a pack that isn't charged, and a pack not yet marked as fitting. */
function Notes({ startedOn, flag, fits, aircraftName, onFit }: { startedOn: string; flag?: PackFlag; fits: boolean; aircraftName: string; onFit(): void }) {
  return (
    <>
      {flag && <p class={styles.note}>This pack is flagged {flag}. Look it over before you fly it, or add an OK again note on its page.</p>}
      {startedOn === 'used' && <p class={styles.note}>This pack is Used: it hasn't been charged since its last flight. It adds no cycle.</p>}
      {startedOn === 'storage' && <p class={styles.note}>This pack is in Storage, not charged.</p>}
      {!fits && (
        <p class={styles.note}>
          This pack isn't marked as fitting {aircraftName}.{' '}
          <button type="button" class={styles.linkButton} onClick={onFit}>
            Fits {aircraftName} from now on
          </button>
        </p>
      )}
    </>
  );
}

function AircraftPicker({
  aircraft,
  current,
  onPick,
  onClose,
}: {
  aircraft: AircraftRow[];
  current?: number;
  onPick(id: number): void;
  onClose(): void;
}) {
  return (
    <Sheet title="Pick an aircraft" onClose={onClose}>
      <ul class={styles.pickList}>
        {aircraft.map((a) => (
          <li key={a.id}>
            <button type="button" class={styles.pick} aria-pressed={a.id === current} onClick={() => onPick(a.id)}>
              <span>{a.name}</span>
              <span class={styles.pickHint}>{a.kind === 'fpv' ? 'FPV' : 'Camera'}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function PackPicker({
  packs,
  aircraft,
  current,
  onPick,
  onClose,
}: {
  packs: PickerPack[];
  aircraft: AircraftRow;
  current?: number;
  onPick(number: number): void;
  onClose(): void;
}) {
  return (
    <Sheet title={`Pick a pack for ${aircraft.name}`} onClose={onClose}>
      {packs.length === 0 && <p class={styles.sheetLine}>No packs yet. Add some on the Packs tab.</p>}
      <ul class={styles.pickList}>
        {packs.map((p) => (
          <li key={p.number}>
            <button type="button" class={styles.pick} aria-pressed={p.number === current} onClick={() => onPick(p.number)}>
              <span>
                Pack {p.number} <span class={styles.pickHint}>{specLabel(p)}</span>
              </span>
              <span class={styles.pickState}>
                {p.flag && <span class={styles.pickHint}>{p.flag}</span>}
                {!p.fit && <span class={styles.pickHint}>doesn't fit</span>}
                <StateChip state={p.chargeState} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

function FlightList({ flights }: { flights: FlightView[] }) {
  return (
    <section aria-label="This session's flights" class={styles.flights}>
      <h2 class={styles.heading}>This session</h2>
      {flights.length === 0 ? (
        <p class={styles.hint}>No flights yet.</p>
      ) : (
        <ol class={styles.flightList}>
          {flights.map((f) => (
            <li key={f.id} class={styles.flightItem}>
              <span class={styles.flightMain}>
                Pack {f.pack.number} · {f.aircraft.name}
              </span>
              <span class={styles.flightTime}>{formatTimer(f.durationSeconds ?? 0)}</span>
              <span class={styles.flightSub}>
                {clockTime(f.startedAt)}
                {f.crash && <strong class={styles.crashTag}> Crash</strong>}
                {f.note && ` · ${f.note}`}
              </span>
              {f.crash && f.mode === 'part107' && f.accident !== undefined && (
                <AccidentAnswer flightId={f.id} accident={f.accident} reportedOn={f.reportedOn} />
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
