import { useState } from 'preact/hooks';
import { localDate, MAINTENANCE_KINDS, type MaintenanceEntry, type MaintenanceKind, type MaintenanceTarget, type TimelineItem } from '../../logbook';
import { Sheet } from '../field/Sheet';
import { useLogbook } from '../logbook-context';
import { shortDate } from '../today/labels';
import { useQuery } from '../use-query';
import { airtimeLabel, flightsLabel, MAINTENANCE_LABELS } from './labels';
import styles from './Maintenance.module.css';

/** What an open entry sheet is for: a new entry (maybe for a crash) or an existing one. */
type Editing = { entry: MaintenanceEntry } | { flightId?: number };

/** Top of an aircraft page: totals, a quiet Inspection due line, and Add entry. */
export function AircraftSummary({ id }: { id: number }) {
  const history = useQuery((l) => l.aircraftHistory(id), [id]);
  const [adding, setAdding] = useState(false);
  if (!history) return null;
  const { totals } = history;
  return (
    <div class={styles.top}>
      <dl class={styles.totals} aria-label="Totals">
        <div class={styles.total}>
          <dt>Flights</dt>
          <dd>{totals.flights}</dd>
        </div>
        <div class={styles.total}>
          <dt>Airtime</dt>
          <dd>{airtimeLabel(totals.airtimeSeconds)}</dd>
        </div>
        <div class={styles.total}>
          <dt>Since inspection</dt>
          <dd>{totals.flightsSinceInspection}</dd>
        </div>
      </dl>
      {totals.flightsSinceInspection >= 25 && <p class={styles.due}>Inspection due · {flightsLabel(totals.flightsSinceInspection)} since the last one</p>}
      <button type="button" class={`${styles.secondary} ${styles.addButton}`} onClick={() => setAdding(true)}>
        Add entry
      </button>
      {adding && <EntrySheet target={{ aircraftId: id }} editing={{}} onClose={() => setAdding(false)} />}
    </div>
  );
}

/** An aircraft's newest-first timeline of entries and crashed flights. A crash offers Log repair. */
export function AircraftTimeline({ id }: { id: number }) {
  const history = useQuery((l) => l.aircraftHistory(id), [id]);
  const [editing, setEditing] = useState<Editing | undefined>();
  if (!history) return null;
  return (
    <>
      <Timeline items={history.timeline} onEdit={(entry) => setEditing({ entry })} onRepair={(flightId) => setEditing({ flightId })} />
      {editing && <EntrySheet target={{ aircraftId: id }} editing={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

/** A gear page's Add entry and its entries (no crashes, no totals). */
export function GearMaintenance({ id }: { id: number }) {
  const history = useQuery((l) => l.gearHistory(id), [id]);
  const [editing, setEditing] = useState<Editing | undefined>();
  if (!history) return null;
  return (
    <>
      <Timeline items={history.timeline} onEdit={(entry) => setEditing({ entry })} />
      <button type="button" class={`${styles.secondary} ${styles.addButton}`} onClick={() => setEditing({})}>
        Add entry
      </button>
      {editing && <EntrySheet target={{ gearId: id }} editing={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

function Timeline({ items, onEdit, onRepair }: { items: TimelineItem[]; onEdit(entry: MaintenanceEntry): void; onRepair?(flightId: number): void }) {
  return (
    <section class={styles.group} aria-labelledby="maintenance-timeline">
      <h2 id="maintenance-timeline" class={styles.heading}>
        Maintenance
      </h2>
      {items.length === 0 && <p class={styles.hint}>No entries yet. Add one for a repair, part swap, firmware or inspection.</p>}
      {items.length > 0 && (
        <ol class={styles.timeline}>
          {items.map((item) =>
            item.type === 'entry' ? (
              <EntryRow key={`e${item.entry.id}`} entry={item.entry} onEdit={onEdit} />
            ) : (
              <CrashRow key={`c${item.flightId}`} item={item} onRepair={onRepair} />
            ),
          )}
        </ol>
      )}
    </section>
  );
}

function EntryRow({ entry, onEdit }: { entry: MaintenanceEntry; onEdit(entry: MaintenanceEntry): void }) {
  const label = `${MAINTENANCE_LABELS[entry.kind]} from ${shortDate(entry.date)}`;
  return (
    <li class={styles.row}>
      <div class={styles.rowText}>
        <span class={styles.kind}>{MAINTENANCE_LABELS[entry.kind]}</span>
        <span class={styles.facts}>
          {shortDate(entry.date)}
          {entry.flightId !== undefined && ' · linked to a crash'}
        </span>
        {entry.note && <span class={styles.body}>{entry.note}</span>}
        {entry.parts && <span class={styles.facts}>Parts: {entry.parts}</span>}
      </div>
      <button type="button" class={styles.secondary} aria-label={`Edit ${label}`} onClick={() => onEdit(entry)}>
        Edit
      </button>
    </li>
  );
}

function CrashRow({ item, onRepair }: { item: Extract<TimelineItem, { type: 'crash' }>; onRepair?(flightId: number): void }) {
  const label = `crash on ${shortDate(item.date)}`;
  return (
    <li class={styles.row}>
      <div class={styles.rowText}>
        <span class={`${styles.kind} ${styles.crashKind}`}>Crash</span>
        <span class={styles.facts}>
          {shortDate(item.date)} · pack {item.packId}
        </span>
        {item.repairs.map((repair) => (
          <span key={repair.id} class={styles.body}>
            {MAINTENANCE_LABELS[repair.kind]}
            {repair.note && `: ${repair.note}`}
          </span>
        ))}
      </div>
      {onRepair && (
        <button type="button" class={styles.secondary} aria-label={`Log repair for ${label}`} onClick={() => onRepair(item.flightId)}>
          Log repair
        </button>
      )}
    </li>
  );
}

function EntrySheet({ target, editing, onClose }: { target: MaintenanceTarget; editing: Editing; onClose(): void }) {
  const logbook = useLogbook();
  const entry = 'entry' in editing ? editing.entry : undefined;
  const flightId = entry ? entry.flightId : (editing as { flightId?: number }).flightId;
  const [date, setDate] = useState(entry?.date ?? localDate(logbook.clock.now()));
  const [kind, setKind] = useState<MaintenanceKind>(entry?.kind ?? (flightId !== undefined ? 'repair' : 'inspection'));
  const [note, setNote] = useState(entry?.note ?? '');
  const [parts, setParts] = useState(entry?.parts ?? '');
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState('');
  const run = (action: Promise<unknown>) => action.then(onClose, (error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  const submit = (event: Event) => {
    event.preventDefault();
    setProblem('');
    void run(
      entry
        ? logbook.editMaintenanceEntry(entry.id, { date, kind, note, parts })
        : logbook.addMaintenanceEntry(target, { date, kind, note, parts, ...(flightId !== undefined && { flightId }) }),
    );
  };
  return (
    <Sheet title={entry ? 'Edit entry' : flightId !== undefined ? 'Log repair' : 'Add entry'} onClose={onClose}>
      <form class={styles.form} onSubmit={submit}>
        {flightId !== undefined && <p class={styles.hint}>Linked to a crash. This clears that crash from the crash check.</p>}
        <label class={styles.field}>
          <span class={styles.label}>Date</span>
          <input class={styles.input} type="date" required value={date} max={localDate(logbook.clock.now())} onInput={(e) => setDate(e.currentTarget.value)} />
        </label>
        <fieldset class={styles.field}>
          <legend class={styles.label}>Kind</legend>
          <div class={styles.ticks}>
            {MAINTENANCE_KINDS.map((k) => (
              <label key={k} class={styles.tick}>
                <input type="radio" name="maintenance-kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
                <span>{MAINTENANCE_LABELS[k]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label class={styles.field}>
          <span class={styles.label}>
            Note <span class={styles.optional}>(optional)</span>
          </span>
          <input class={styles.input} value={note} maxLength={300} autocomplete="off" onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
        <label class={styles.field}>
          <span class={styles.label}>
            Parts <span class={styles.optional}>(optional)</span>
          </span>
          <input class={styles.input} value={parts} maxLength={300} autocomplete="off" onInput={(e) => setParts(e.currentTarget.value)} />
        </label>
        <div class={styles.actions}>
          <button type="submit" class={styles.primary}>
            Save
          </button>
          <button type="button" class={styles.secondary} onClick={onClose}>
            Cancel
          </button>
          {entry && !confirming && (
            <button type="button" class={styles.warn} onClick={() => setConfirming(true)}>
              Delete entry
            </button>
          )}
        </div>
        {entry && confirming && (
          <div class={styles.confirm} role="group" aria-label="Confirm delete">
            <p>
              Delete this entry? This can't be undone.
              {entry.kind === 'inspection' && ' The flights-since-inspection count goes back to what it was before this inspection.'}
              {entry.flightId !== undefined && ' Its crash goes back on the crash check.'}
            </p>
            <div class={styles.actions}>
              <button type="button" class={styles.warn} onClick={() => void run(logbook.deleteMaintenanceEntry(entry.id))}>
                Delete the entry
              </button>
              <button type="button" class={styles.secondary} onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </div>
          </div>
        )}
        <p class={styles.problem} role="alert">
          {problem}
        </p>
      </form>
    </Sheet>
  );
}
