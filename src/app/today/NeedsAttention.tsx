import { useState } from 'preact/hooks';
import { localDate, type AccidentItem, type AttentionItem, type ExpiryItem } from '../../logbook';
import { Sheet } from '../field/Sheet';
import { useLogbook } from '../logbook-context';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { REMINDER_ADVICE, reminderLabel } from '../packs/labels';
import { crashCheckLabel, shortDate } from './labels';
import styles from './Today.module.css';

/** Today's one ordered list of what to deal with before flying; the data module decides the order. */
export function NeedsAttention() {
  const items = useQuery((l) => l.needsAttention());
  if (!items) return null;
  return (
    <section class={styles.section} aria-labelledby="needs-attention">
      <h2 id="needs-attention" class={styles.heading}>
        Needs attention
      </h2>
      {items.length === 0 ? (
        <p class={styles.quiet}>Nothing needs attention.</p>
      ) : (
        <ul class={styles.list} role="list">
          {items.map((item) => (
            <AttentionLine key={item.key} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** One needs-attention line with its inline actions; Put away reuses it for accidents and crash checks. */
export function AttentionLine({ item }: { item: AttentionItem }) {
  switch (item.kind) {
    case 'accident':
      return <Accident item={item} />;
    case 'aircraft-crash-check':
      return <AircraftCheck item={item} />;
    case 'pack-crash-check':
      return <PackCheck item={item} />;
    case 'retire-hint':
      return <RetireHint item={item} />;
    case 'inspection-due':
      return <InspectionDue item={item} />;
    case 'pack-reminder':
      return <PackReminder item={item} />;
    case 'expiry':
      return <Expiry item={item} />;
  }
}

function useAttempt() {
  const [problem, setProblem] = useState('');
  const attempt = (action: () => Promise<unknown>) => {
    setProblem('');
    action().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };
  return { problem, attempt };
}

function Accident({ item }: { item: AccidentItem }) {
  const logbook = useLogbook();
  const [reporting, setReporting] = useState(false);
  const { problem, attempt } = useAttempt();
  const label = `${item.aircraft}, pack ${item.pack}`;
  return (
    <li class={`${styles.item} ${styles.accident}`}>
      <span class={styles.what}>Reportable accident · {label}</span>
      {item.overdue ? (
        <span class={styles.overdue}>Overdue · was due {shortDate(item.reportBy)}</span>
      ) : (
        <span class={styles.when}>
          Report by {shortDate(item.reportBy)}
          {item.daysLeft === 0 && ' (today)'}
        </span>
      )}
      <div class={styles.actions}>
        <button type="button" class={`${styles.button} ${styles.primary}`} aria-label={`Mark reported: ${label}`} onClick={() => setReporting(true)}>
          Mark reported
        </button>
        <button type="button" class={styles.plain} aria-label={`Not reportable: ${label}`} onClick={() => attempt(() => logbook.setAccidentAnswer(item.flightId, false))}>
          Not reportable
        </button>
      </div>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
      {reporting && <ReportedSheet item={item} onClose={() => setReporting(false)} />}
    </li>
  );
}

function ReportedSheet({ item, onClose }: { item: AccidentItem; onClose(): void }) {
  const logbook = useLogbook();
  const [on, setOn] = useState(() => localDate(logbook.clock.now()));
  const [reference, setReference] = useState('');
  const [problem, setProblem] = useState('');
  const submit = (event: Event) => {
    event.preventDefault();
    setProblem('');
    logbook.markReported(item.flightId, { on, reference }).then(onClose, (error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };
  return (
    <Sheet title="Mark reported" onClose={onClose}>
      <p class={styles.quiet}>
        {item.aircraft}, pack {item.pack}. Record when you reported it to the FAA.
      </p>
      <form class={styles.form} onSubmit={submit}>
        <label class={styles.field}>
          <span class={styles.label}>Reported on</span>
          <input class={styles.input} type="date" required value={on} max={localDate(logbook.clock.now())} onInput={(e) => setOn(e.currentTarget.value)} />
        </label>
        <label class={styles.field}>
          <span class={styles.label}>Reference (optional)</span>
          <input class={styles.input} value={reference} maxLength={80} autocomplete="off" onInput={(e) => setReference(e.currentTarget.value)} />
        </label>
        <div class={styles.actions}>
          <button type="submit" class={`${styles.button} ${styles.primary}`}>
            Save
          </button>
          <button type="button" class={styles.button} onClick={onClose}>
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

function AircraftCheck({ item }: { item: Extract<AttentionItem, { kind: 'aircraft-crash-check' }> }) {
  const logbook = useLogbook();
  const { problem, attempt } = useAttempt();
  return (
    <li class={styles.item}>
      <span class={styles.what}>{item.name}</span>
      <span class={styles.when}>{crashCheckLabel(item.crashes)}</span>
      <div class={styles.actions}>
        <button type="button" class={styles.button} aria-label={`Checked, it's fine: ${item.name}`} onClick={() => attempt(() => logbook.clearAircraftCrashCheck(item.aircraftId))}>
          Checked, it's fine
        </button>
      </div>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </li>
  );
}

function PackCheck({ item }: { item: Extract<AttentionItem, { kind: 'pack-crash-check' }> }) {
  const logbook = useLogbook();
  const { problem, attempt } = useAttempt();
  return (
    <li class={styles.item}>
      <span class={styles.what}>Pack {item.number}</span>
      <span class={styles.when}>{crashCheckLabel(item.crashes)}</span>
      <div class={styles.actions}>
        <button type="button" class={styles.button} aria-label={`Looks fine: pack ${item.number}`} onClick={() => attempt(() => logbook.clearPackCrashCheck(item.number))}>
          Looks fine
        </button>
        <a class={styles.plain} href={hrefFor('packs', String(item.number))} aria-label={`Retire: pack ${item.number}`}>
          Retire
        </a>
      </div>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </li>
  );
}

function RetireHint({ item }: { item: Extract<AttentionItem, { kind: 'retire-hint' }> }) {
  const logbook = useLogbook();
  const { problem, attempt } = useAttempt();
  return (
    <li class={styles.item}>
      <span class={styles.what}>Retire? Pack {item.number}</span>
      <span class={styles.when}>{item.reason === 'flagged' ? `Flagged ${item.flag}` : `${item.cycles} cycles`}</span>
      <div class={styles.actions}>
        <a class={styles.plain} href={hrefFor('packs', String(item.number))} aria-label={`Open pack ${item.number}`}>
          Open pack
        </a>
        {item.reason === 'cycles' && (
          <button type="button" class={styles.button} aria-label={`Keep flying: pack ${item.number}`} onClick={() => attempt(() => logbook.keepFlying(item.number))}>
            Keep flying
          </button>
        )}
      </div>
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </li>
  );
}

function InspectionDue({ item }: { item: Extract<AttentionItem, { kind: 'inspection-due' }> }) {
  return (
    <li class={styles.item}>
      <span class={styles.what}>Inspection due · {item.name}</span>
      <span class={styles.when}>{item.flights} flights since the last one</span>
      <div class={styles.actions}>
        <a class={styles.plain} href={hrefFor('more', 'gear', 'aircraft', String(item.aircraftId))} aria-label={`Open ${item.name}`}>
          Open aircraft
        </a>
      </div>
    </li>
  );
}

const EXPIRY_WHAT: Record<ExpiryItem['what'], string> = {
  'pilot-registration': 'Pilot registration',
  'aircraft-registration': 'Aircraft registration',
  'recurrent-training': 'Part 107 recurrent training',
};

/** A registration or recurrent training due within 30 days, or past due. The tap goes to where it is edited. */
function Expiry({ item }: { item: ExpiryItem }) {
  const label = item.aircraft ? `${EXPIRY_WHAT[item.what]} · ${item.aircraft}` : EXPIRY_WHAT[item.what];
  const href = item.aircraftId !== undefined ? hrefFor('more', 'gear', 'aircraft', String(item.aircraftId)) : hrefFor('more', 'papers');
  return (
    <li class={styles.item}>
      <span class={styles.what}>{label}</span>
      {item.expired ? (
        <span class={styles.overdue}>Expired · {shortDate(item.on)}</span>
      ) : (
        <span class={styles.when}>
          {item.what === 'recurrent-training' ? 'Due' : 'Expires'} {shortDate(item.on)} · {item.daysLeft === 0 ? 'today' : `${item.daysLeft} ${item.daysLeft === 1 ? 'day' : 'days'} left`}
        </span>
      )}
      <div class={styles.actions}>
        <a class={styles.plain} href={href} aria-label={`Update: ${label}`}>
          Update
        </a>
      </div>
    </li>
  );
}

function PackReminder({ item }: { item: Extract<AttentionItem, { kind: 'pack-reminder' }> }) {
  return (
    <li class={styles.item}>
      <a class={styles.reminder} href={hrefFor('packs', 'waiting', item.reason)}>
        <span class={styles.what}>{reminderLabel(item.reason, item.count)}</span>
        <span class={styles.when}>{REMINDER_ADVICE[item.reason]}</span>
      </a>
    </li>
  );
}
