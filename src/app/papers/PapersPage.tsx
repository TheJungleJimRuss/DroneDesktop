import { useState } from 'preact/hooks';
import { FLIGHT_MODES, type FlightMode, type Papers } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { BackToMore } from '../screens/BackLink';
import { Screen } from '../screens/Screen';
import { useUnsavedInput } from '../sync/holds';
import { useQuery } from '../use-query';
import { MODE_LABELS, PapersCard } from './PapersCard';
import styles from './Papers.module.css';

/** More › Papers: the pilot's name, registration, TRUST and Part 107 certificate, and a way to show the Papers card. */
export function PapersPage() {
  const papers = useQuery((l) => l.papers());
  return (
    <Screen title="Papers" kicker="Your registration, TRUST and Part 107 certificate.">
      <BackToMore />
      {papers && <PapersForm key="form" papers={papers} />}
      <ShowCard />
    </Screen>
  );
}

function PapersForm({ papers }: { papers: Papers }) {
  const logbook = useLogbook();
  const [pilotName, setPilotName] = useState(papers.pilotName ?? '');
  const [registrationNumber, setRegistrationNumber] = useState(papers.registrationNumber ?? '');
  const [registrationExpiresOn, setRegistrationExpiresOn] = useState(papers.registrationExpiresOn ?? '');
  const [trustPassed, setTrustPassed] = useState(papers.trustPassed);
  const [trustNumber, setTrustNumber] = useState(papers.trustNumber ?? '');
  const [certificateNumber, setCertificateNumber] = useState(papers.certificateNumber ?? '');
  const [recurrentDueOn, setRecurrentDueOn] = useState(papers.recurrentDueOn ?? '');
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState('');
  const markSaved = useUnsavedInput([pilotName, registrationNumber, registrationExpiresOn, trustPassed, trustNumber, certificateNumber, recurrentDueOn]);

  const submit = (event: Event) => {
    event.preventDefault();
    setProblem('');
    setSaved('');
    logbook
      .savePapers({ pilotName, registrationNumber, registrationExpiresOn, trustPassed, trustNumber, certificateNumber, recurrentDueOn })
      .then(
        () => (markSaved(), setSaved('Papers saved.')),
        (error: unknown) => setProblem(error instanceof Error ? error.message : String(error)),
      );
  };

  const text = (label: string, value: string, set: (v: string) => void, optional = false) => (
    <label class={styles.field}>
      <span class={styles.label}>
        {label} {optional && <span class={styles.optional}>(optional)</span>}
      </span>
      <input class={styles.input} value={value} autocomplete="off" onInput={(e) => set(e.currentTarget.value)} />
    </label>
  );
  const date = (label: string, value: string, set: (v: string) => void) => (
    <label class={styles.field}>
      <span class={styles.label}>{label}</span>
      <input class={styles.input} type="date" value={value} onInput={(e) => set(e.currentTarget.value)} />
    </label>
  );

  return (
    <form class={styles.form} onSubmit={submit}>
      <section class={styles.pair} aria-label="Pilot">
        <h2 class={styles.heading}>Pilot</h2>
        {text('Name', pilotName, setPilotName)}
      </section>
      <section class={styles.pair} aria-label="Pilot registration">
        <h2 class={styles.heading}>Pilot registration</h2>
        {text('Registration number', registrationNumber, setRegistrationNumber)}
        {date('Expires', registrationExpiresOn, setRegistrationExpiresOn)}
      </section>
      <section class={styles.pair} aria-label="TRUST">
        <h2 class={styles.heading}>TRUST</h2>
        <label class={styles.tick}>
          <input type="checkbox" checked={trustPassed} onChange={(e) => setTrustPassed(e.currentTarget.checked)} />
          Passed
        </label>
        {text('Certificate number', trustNumber, setTrustNumber, true)}
      </section>
      <section class={styles.pair} aria-label="Part 107 certificate">
        <h2 class={styles.heading}>Part 107 certificate</h2>
        {text('Certificate number', certificateNumber, setCertificateNumber)}
        {date('Recurrent training due', recurrentDueOn, setRecurrentDueOn)}
      </section>
      <div class={styles.actions}>
        <button type="submit" class={styles.primary}>
          Save papers
        </button>
      </div>
      <p class={styles.saved} role="status">
        {saved}
      </p>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </form>
  );
}

/** Opens the Papers card from here: pick a mode and an aircraft, then show it. */
function ShowCard() {
  const aircraft = useQuery((l) => l.aircraftGearList().then((list) => list.aircraft.flatMap((g) => g.items)));
  const [mode, setMode] = useState<FlightMode>('recreational');
  const [aircraftId, setAircraftId] = useState<number | undefined>();
  const [open, setOpen] = useState(false);
  return (
    <section class={styles.section} aria-label="Show Papers card">
      <h2 class={styles.heading}>Papers card</h2>
      <p class={styles.hint}>A full-screen card to show an officer.</p>
      <fieldset class={styles.field}>
        <legend class={styles.label}>Mode</legend>
        <div class={styles.choices}>
          {FLIGHT_MODES.map((value) => (
            <label key={value} class={styles.choice}>
              <input type="radio" name="card-mode" value={value} checked={mode === value} onChange={() => setMode(value)} />
              <span>{MODE_LABELS[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label class={styles.field} style={{ marginTop: '14px' }}>
        <span class={styles.label}>Aircraft</span>
        <select class={styles.input} value={aircraftId ?? ''} onChange={(e) => setAircraftId(e.currentTarget.value ? Number(e.currentTarget.value) : undefined)}>
          <option value="">No aircraft</option>
          {aircraft?.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <div class={styles.actions} style={{ marginTop: '14px' }}>
        <button type="button" class={styles.secondary} onClick={() => setOpen(true)}>
          Show Papers card
        </button>
      </div>
      {open && <PapersCard mode={mode} aircraftId={aircraftId} onClose={() => setOpen(false)} />}
    </section>
  );
}
