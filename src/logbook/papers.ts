import type { AircraftRow, FlightMode, FlightRow, GearRow, LogbookDb, RidMethod } from './db';
import { RID_METHODS } from './db';
import { daysBetween, localDate } from './crashes';
import type { Clock } from './index';

export type { RidMethod } from './db';
export { RID_METHODS };

/** Days before an expiry that its needs-attention line appears. */
export const EXPIRY_WARN_DAYS = 30;

/** The pilot's own documents (ticket 11). Kept in the settings table under one key, so backup already covers them. */
export interface Papers {
  pilotName?: string;
  /** The pilot's recreational FAA registration. */
  registrationNumber?: string;
  /** Local date, YYYY-MM-DD. */
  registrationExpiresOn?: string;
  trustPassed: boolean;
  trustNumber?: string;
  /** The Part 107 certificate. */
  certificateNumber?: string;
  recurrentDueOn?: string;
}

const PAPERS_KEY = 'papers';
const TEXT_FIELDS = ['pilotName', 'registrationNumber', 'trustNumber', 'certificateNumber'] as const;
const DATE_FIELDS = ['registrationExpiresOn', 'recurrentDueOn'] as const;

/** What the Papers page saves: only the fields given change; an empty text or date clears it. */
export type PapersChanges = Partial<Papers>;

export interface AircraftRegistrationInput {
  /** Empty clears the registration and its expiry. */
  number: string;
  expiresOn?: string;
}

/** `method` undefined clears it. `moduleId` is only used with Module (one pick; the module leaves any other aircraft). */
export interface RemoteIdInput {
  method?: RidMethod;
  moduleId?: number;
}

/** A RID module for the pick list, with where it is fitted now. */
export interface RidModuleChoice {
  id: number;
  name: string;
  serial?: string;
  fittedTo?: { id: number; name: string };
}

export type StartMarkKind =
  | 'no-aircraft-registration'
  | 'no-pilot-registration'
  | 'no-remote-id'
  | 'module-not-picked'
  | 'fria-not-here'
  | 'registration-expired'
  | 'training-expired';

/** A quiet mark at Start. `fix` says which page the tap goes to: the aircraft's page or Papers. */
export interface StartMark {
  kind: StartMarkKind;
  text: string;
  fix: 'aircraft' | 'papers';
}

export interface ExpiryItem {
  kind: 'expiry';
  key: string;
  what: 'pilot-registration' | 'aircraft-registration' | 'recurrent-training';
  aircraftId?: number;
  aircraft?: string;
  /** Local date it expires or falls due. */
  on: string;
  /** Days left; negative once expired. */
  daysLeft: number;
  expired: boolean;
}

/** One line of the Papers card; no `value` shows as "Not set". */
export interface PapersCardLine {
  label: string;
  value?: string;
  /** e.g. "Expires Dec 4, 2027". */
  detail?: string;
  expired?: boolean;
}

export interface PapersCard {
  mode: FlightMode;
  aircraft?: string;
  lines: PapersCardLine[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanDate(value: string | undefined, what: string): string | undefined {
  const date = (value ?? '').trim();
  if (!date) return undefined;
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) throw new Error(`${what} is not a date`);
  return date;
}

export async function readPapers(db: LogbookDb): Promise<Papers> {
  const row = await db.settings.get(PAPERS_KEY);
  return { trustPassed: false, ...((row?.value as Partial<Papers> | undefined) ?? {}) };
}

/** What Start writes into a flight: the registration number in force and the Remote ID method with module serial. */
export async function startSnapshot(db: LogbookDb, aircraft: AircraftRow, mode: FlightMode): Promise<Partial<FlightRow>> {
  const papers = await readPapers(db);
  const registration = mode === 'part107' ? aircraft.registrationNumber : papers.registrationNumber;
  const module = aircraft.ridMethod === 'module' && aircraft.ridModuleId !== undefined ? await db.gear.get(aircraft.ridModuleId) : undefined;
  return {
    ...(registration && { registrationNumber: registration }),
    ...(aircraft.ridMethod && { ridMethod: aircraft.ridMethod }),
    ...(module?.serial && { ridModuleSerial: module.serial }),
  };
}

const RID_LABELS: Record<RidMethod, string> = { standard: 'Standard', module: 'Module', fria: 'FRIA only' };
export const ridMethodLabel = (method: RidMethod): string => RID_LABELS[method];

export function papersCommands(db: LogbookDb, clock: Clock) {
  const today = () => localDate(clock.now());

  /** Expired means strictly before today: the last day is still good. */
  const expired = (on: string | undefined) => on !== undefined && daysBetween(today(), on) < 0;

  const expiryItems = async (): Promise<ExpiryItem[]> => {
    const now = today();
    const papers = await readPapers(db);
    const items: ExpiryItem[] = [];
    const add = (item: Omit<ExpiryItem, 'kind' | 'daysLeft' | 'expired'>) => {
      const daysLeft = daysBetween(now, item.on);
      if (daysLeft <= EXPIRY_WARN_DAYS) items.push({ kind: 'expiry', ...item, daysLeft, expired: daysLeft < 0 });
    };
    if (papers.registrationNumber && papers.registrationExpiresOn) add({ key: 'expiry-pilot-registration', what: 'pilot-registration', on: papers.registrationExpiresOn });
    if (papers.recurrentDueOn) add({ key: 'expiry-recurrent-training', what: 'recurrent-training', on: papers.recurrentDueOn });
    for (const a of await db.aircraft.toArray()) {
      if (a.retired || !a.registrationNumber || !a.registrationExpiresOn) continue;
      add({ key: `expiry-aircraft-${a.id}`, what: 'aircraft-registration', aircraftId: a.id, aircraft: a.name, on: a.registrationExpiresOn });
    }
    return items.sort((a, b) => a.on.localeCompare(b.on) || a.key.localeCompare(b.key));
  };

  return {
    papers: () => readPapers(db),

    /** Saves the Papers page. Dates must be real dates; blank text or dates are cleared. */
    async savePapers(changes: PapersChanges): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const next: Record<string, unknown> = { ...(await readPapers(db)) };
        for (const key of TEXT_FIELDS) {
          if (changes[key] === undefined) continue;
          const text = changes[key]!.trim();
          if (text) next[key] = text;
          else delete next[key];
        }
        for (const key of DATE_FIELDS) {
          if (changes[key] === undefined) continue;
          const date = cleanDate(changes[key], 'That date');
          if (date) next[key] = date;
          else delete next[key];
        }
        if (changes.trustPassed !== undefined) next.trustPassed = changes.trustPassed;
        await db.settings.put({ key: PAPERS_KEY, value: next });
      });
    },

    /** Sets or clears an aircraft's Part 107 registration. */
    async setAircraftRegistration(aircraftId: number, input: AircraftRegistrationInput): Promise<void> {
      const number = input.number.trim();
      const expiresOn = cleanDate(input.expiresOn, 'The expiry');
      if (!number && expiresOn) throw new Error('Enter the registration number with its expiry');
      await db.transaction('rw', db.aircraft, async () => {
        const row = await db.aircraft.get(aircraftId);
        if (!row) throw new Error('That aircraft was not found');
        const { registrationNumber: _n, registrationExpiresOn: _e, ...rest } = row;
        await db.aircraft.put({ ...rest, ...(number && { registrationNumber: number }), ...(expiresOn && { registrationExpiresOn: expiresOn }) });
      });
    },

    /** Sets or clears an aircraft's Remote ID method. Picking a module that sits on another aircraft moves it here. */
    async setRemoteId(aircraftId: number, input: RemoteIdInput): Promise<void> {
      const { method, moduleId } = input;
      if (method !== undefined && !RID_METHODS.includes(method)) throw new Error('That is not a Remote ID method');
      await db.transaction('rw', db.aircraft, db.gear, async () => {
        const row = await db.aircraft.get(aircraftId);
        if (!row) throw new Error('That aircraft was not found');
        const { ridMethod: _m, ridModuleId: _g, ...rest } = row;
        let picked: number | undefined;
        if (method === 'module' && moduleId !== undefined) {
          const gear = await db.gear.get(moduleId);
          if (!gear || gear.category !== 'rid-module') throw new Error('That is not a RID module');
          picked = moduleId;
          // a module is fitted to one aircraft at a time
          await db.aircraft.where('id').notEqual(aircraftId).filter((a) => a.ridModuleId === moduleId).modify((a) => {
            delete a.ridModuleId;
          });
        }
        await db.aircraft.put({ ...rest, ...(method && { ridMethod: method }), ...(picked !== undefined && { ridModuleId: picked }) });
      });
    },

    /** Active RID modules, A-Z, with the aircraft each is fitted to. */
    async ridModules(): Promise<RidModuleChoice[]> {
      const [gear, aircraft] = await Promise.all([db.gear.toArray(), db.aircraft.toArray()]);
      const fitted = new Map(aircraft.filter((a) => a.ridModuleId !== undefined).map((a) => [a.ridModuleId!, a]));
      const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
      return gear
        .filter((g: GearRow) => g.category === 'rid-module' && !g.retired)
        .sort((a, b) => collator.compare(a.name, b.name))
        .map((g) => ({ id: g.id, name: g.name, ...(g.serial && { serial: g.serial }), ...(fitted.has(g.id) && { fittedTo: { id: fitted.get(g.id)!.id, name: fitted.get(g.id)!.name } }) }));
    },

    /**
     * The quiet marks Start shows for an aircraft at a spot in a mode (none means all in order). Never a block.
     * Part 107 wants the aircraft's registration, Recreational the pilot's; FRIA only is fine at a FRIA spot.
     */
    async startMarks(aircraftId: number, context: { mode: FlightMode; spotId?: number }): Promise<StartMark[]> {
      return db.transaction('r', db.aircraft, db.gear, db.settings, db.spots, async () => {
        const aircraft = await db.aircraft.get(aircraftId);
        if (!aircraft) return [];
        const papers = await readPapers(db);
        const marks: StartMark[] = [];
        const mark = (kind: StartMarkKind, text: string, fix: StartMark['fix']) => marks.push({ kind, text, fix });
        const part107 = context.mode === 'part107';

        if (part107) {
          if (!aircraft.registrationNumber) mark('no-aircraft-registration', 'No aircraft registration', 'aircraft');
          else if (expired(aircraft.registrationExpiresOn)) mark('registration-expired', 'Aircraft registration expired', 'aircraft');
          if (expired(papers.recurrentDueOn)) mark('training-expired', 'Recurrent training expired', 'papers');
        } else if (!papers.registrationNumber) {
          mark('no-pilot-registration', 'No pilot registration', 'papers');
        } else if (expired(papers.registrationExpiresOn)) {
          mark('registration-expired', 'Pilot registration expired', 'papers');
        }

        if (!aircraft.ridMethod) mark('no-remote-id', 'No Remote ID method', 'aircraft');
        else if (aircraft.ridMethod === 'module') {
          const module = aircraft.ridModuleId !== undefined ? await db.gear.get(aircraft.ridModuleId) : undefined;
          if (!module) mark('module-not-picked', 'Remote ID module not picked', 'aircraft');
        } else if (aircraft.ridMethod === 'fria') {
          const spot = context.spotId !== undefined ? await db.spots.get(context.spotId) : undefined;
          if (!spot?.fria) mark('fria-not-here', 'FRIA only, and this spot is not a FRIA', 'aircraft');
        }
        return marks;
      });
    },

    /** The Papers card for a mode and (optionally) an aircraft: what applies, with "Not set" (no value) for what is missing. */
    async papersCard(mode: FlightMode, aircraftId?: number): Promise<PapersCard> {
      return db.transaction('r', db.aircraft, db.gear, db.settings, async () => {
        const papers = await readPapers(db);
        const aircraft = aircraftId !== undefined ? await db.aircraft.get(aircraftId) : undefined;
        const lines: PapersCardLine[] = [{ label: 'Pilot', ...(papers.pilotName && { value: papers.pilotName }) }];
        const expiry = (on: string | undefined, word: string) => (on ? { detail: `${word} ${on}`, expired: expired(on) } : {});
        if (mode === 'part107') {
          lines.push({ label: 'Part 107 certificate', ...(papers.certificateNumber && { value: papers.certificateNumber }) });
          lines.push({ label: 'Recurrent training due', ...(papers.recurrentDueOn && { value: papers.recurrentDueOn, expired: expired(papers.recurrentDueOn) }) });
          lines.push({
            label: 'Aircraft registration',
            ...(aircraft?.registrationNumber && { value: aircraft.registrationNumber, ...expiry(aircraft.registrationExpiresOn, 'Expires') }),
          });
        } else {
          lines.push({ label: 'Pilot registration', ...(papers.registrationNumber && { value: papers.registrationNumber, ...expiry(papers.registrationExpiresOn, 'Expires') }) });
          lines.push({ label: 'TRUST', ...(papers.trustPassed && { value: papers.trustNumber ? `Passed · ${papers.trustNumber}` : 'Passed' }) });
        }
        if (aircraft) {
          const module = aircraft.ridMethod === 'module' && aircraft.ridModuleId !== undefined ? await db.gear.get(aircraft.ridModuleId) : undefined;
          lines.push({
            label: 'Remote ID',
            ...(aircraft.ridMethod && {
              value: ridMethodLabel(aircraft.ridMethod),
              ...(aircraft.ridMethod === 'module' && { detail: module ? `${module.name}${module.serial ? ` · serial ${module.serial}` : ''}` : 'Module not picked' }),
            }),
          });
        }
        return { mode, ...(aircraft && { aircraft: aircraft.name }), lines };
      });
    },

    /** Expiry lines for needs attention (see `todayCommands`). */
    expiryItems,
  };
}

/** The expiry slot's builder, shared with the needs-attention list. */
export const expiryAttention = (db: LogbookDb, clock: Clock): Promise<ExpiryItem[]> => papersCommands(db, clock).expiryItems();
