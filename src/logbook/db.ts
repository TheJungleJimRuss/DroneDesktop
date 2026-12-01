import Dexie, { type EntityTable } from 'dexie';

/**
 * Dexie schema. Only the logbook data module imports this file (ADR 0001).
 * Every schema change adds a `this.version(n).stores(...).upgrade(...)` below, with a test against fake-indexeddb.
 * The highest version here is the app's data version (`Logbook.schemaVersion` reads it from Dexie).
 */

export interface SettingRow {
  key: string;
  value: unknown;
}

export type AircraftKind = 'fpv' | 'camera';
export const GEAR_CATEGORIES = ['radio', 'goggles', 'charger', 'camera', 'rid-module', 'other'] as const;
export type GearCategory = (typeof GEAR_CATEGORIES)[number];

export interface AircraftRow {
  id: number;
  name: string;
  kind: AircraftKind;
  note: string;
  retired: boolean;
  /** ISO time from the logbook clock. */
  addedAt: string;
  /** Ticket 11: the Part 107 aircraft registration number and its expiry (local date, YYYY-MM-DD). */
  registrationNumber?: string;
  registrationExpiresOn?: string;
  /** Ticket 11: how the aircraft meets Remote ID; Module also names the RID module gear item fitted. */
  ridMethod?: RidMethod;
  ridModuleId?: number;
}

export const RID_METHODS = ['standard', 'module', 'fria'] as const;
export type RidMethod = (typeof RID_METHODS)[number];

export interface GearRow {
  id: number;
  name: string;
  category: GearCategory;
  note: string;
  retired: boolean;
  addedAt: string;
  /** Ticket 11: a RID module's serial number (kept only for the RID module category). */
  serial?: string;
}

/**
 * Flights and maintenance entries get their fields in tickets 04 and 10. Version 2 declares the
 * tables with only the indexes the aircraft and gear delete guard reads.
 */
export interface FlightRow {
  id: number;
  aircraftId: number;
  /** The pack number the flight used; version 3 indexes it for the pack delete guard. */
  packId: number;
  /** Version 4: the session the flight belongs to. */
  sessionId: number;
  /** ISO time of Start. A flight with no `endedAt` is running (or, later, Stop missed). */
  startedAt: string;
  endedAt?: string;
  crash: boolean;
  note: string;
  /** The pack's charge state at Start; Used or Storage earns a light warning. */
  startedOn: ChargeState;
  /** Ticket 05: a flight left running at a stale close. It keeps no `endedAt`; it is fixed by hand in Flights. */
  stopMissed?: boolean;
  /** Ticket 08, Part 107 crashes only: the answer to "Anyone hurt, or over $500 damage to other property?". Yes is a reportable accident. */
  accident?: boolean;
  /** Ticket 08: local date (YYYY-MM-DD) the reportable accident was reported, and the pilot's optional reference. */
  reportedOn?: string;
  reportRef?: string;
  /** Ticket 08: ISO time "Checked, it's fine" cleared the aircraft's crash check for this crash. */
  aircraftCheckedAt?: string;
  /** Ticket 08: ISO time "Looks fine" cleared the pack's crash check for this crash. */
  packCheckedAt?: string;
  /** Ticket 11: what was in force at Start. The registration number used (pilot's for Recreational, the aircraft's for Part 107), the Remote ID method and the module's serial. Later changes never touch these. */
  registrationNumber?: string;
  ridMethod?: RidMethod;
  ridModuleSerial?: string;
}

export const FLIGHT_MODES = ['recreational', 'part107'] as const;
export type FlightMode = (typeof FLIGHT_MODES)[number];
export type SessionEndReason = 'end' | 'another-spot' | 'stale';

/** A named place the pilot flies from. */
export interface SpotRow {
  id: number;
  name: string;
  lat?: number;
  lon?: number;
  /** Version 6: an optional METAR station code, e.g. KAUS; with one, setup links to aviationweather.gov. */
  metar?: string;
  /** Version 6: the spot lies in an FAA-recognized identification area. */
  fria?: boolean;
  addedAt: string;
}

/** A run of flights at one spot under one flight mode; running while it has no `endedAt`. */
export interface SessionRow {
  id: number;
  spotId: number;
  mode: FlightMode;
  startedAt: string;
  endedAt?: string;
  endReason?: SessionEndReason;
  /** Ticket 05: ISO time the session was last reopened with Resume; counts as activity for the stale check. */
  resumedAt?: string;
  /** Ticket 05: ISO time the pilot dismissed the stale-close line or tapped Done on the summary. */
  acknowledgedAt?: string;
  /** Version 6, Part 107 only: airspace / LAANC authorization, as the pilot words it. */
  authorization?: string;
  /** Version 6, Part 107 only: the purpose or client. */
  purpose?: string;
  /** Version 5: the preflight check's snapshot; absent until the checklist is first opened. */
  preflight?: PreflightSnapshot;
}

export const WIND_BANDS = ['calm', 'light', 'moderate', 'strong'] as const;
export const VISIBILITIES = ['3sm-or-more', 'under-3sm'] as const;
export const CLOUDS = ['clear', 'scattered', 'overcast', 'low-ceiling'] as const;
export const TEMPERATURES = ['cold', 'mild', 'hot'] as const;
export const PRECIPITATIONS = ['none', 'drizzle', 'rain', 'snow'] as const;

/** Version 6: one timed set of weather picks for a session. Every pick is optional; at least one is set. */
export interface WeatherCheckRow {
  id: number;
  sessionId: number;
  /** ISO time the check was taken. */
  at: string;
  wind?: (typeof WIND_BANDS)[number];
  gusty?: boolean;
  visibility?: (typeof VISIBILITIES)[number];
  clouds?: (typeof CLOUDS)[number];
  temperature?: (typeof TEMPERATURES)[number];
  precipitation?: (typeof PRECIPITATIONS)[number];
}

/** The flight modes that have a checklist (the same as FLIGHT_MODES). */
export const CHECKLIST_MODES = ['recreational', 'part107'] as const;
export type ChecklistMode = (typeof CHECKLIST_MODES)[number];

export interface ChecklistItem {
  id: number;
  text: string;
}

/** Version 5: a mode's customised checklist. No row means the default list. */
export interface ChecklistRow {
  mode: ChecklistMode;
  items: ChecklistItem[];
  /** The next item id to hand out, so ids never repeat after a delete. */
  nextId: number;
}

/** A copy of the checklist's items taken when the preflight check opens, with each tick's time. */
export interface PreflightSnapshot {
  mode: ChecklistMode;
  items: (ChecklistItem & { tickedAt?: string })[];
  openedAt: string;
  /** Set when Done · Start or Start anyway let the session's first Start through; later Starts skip the checklist. */
  passedAt?: string;
}

export const CHARGE_STATES = ['charged', 'used', 'storage', 'retired'] as const;
export type ChargeState = (typeof CHARGE_STATES)[number];

/** A pack. Its primary key is the pack number from the counter (the number on its sticker). */
export interface PackRow {
  number: number;
  chargeState: ChargeState;
  /** Cells 1–6 (1S–6S), if known. */
  cells?: number;
  /** Capacity in mAh, if known. */
  capacity?: number;
  cycles: number;
  /** Aircraft ids the pack fits. */
  fits: number[];
  /** ISO time from the logbook clock; age counts from here. */
  addedAt: string;
  /** Version 7: ISO time the pack entered its charge state; absent on older packs, which count from `addedAt`. */
  stateSince?: string;
  /** Version 7: the cycle count at which the Retire? hint shows; 150 when absent. "Keep flying" raises it by 50. */
  cycleHintAt?: number;
}

export const PACK_NOTE_KINDS = ['puffed', 'damaged', 'ok', 'other'] as const;
export type PackNoteKind = (typeof PACK_NOTE_KINDS)[number];

/** Version 7: a dated note on a pack's page. Puffed and Damaged flag the pack until a later OK again. */
export interface PackNoteRow {
  id: number;
  packId: number;
  /** ISO time the note was added (from the logbook clock). */
  at: string;
  kind: PackNoteKind;
  text: string;
}

/** Named counters that only rise, e.g. `packNumber` holds the last pack number handed out. */
export interface CounterRow {
  name: string;
  value: number;
}

export const MAINTENANCE_KINDS = ['repair', 'part-swap', 'firmware', 'inspection', 'other'] as const;
export type MaintenanceKind = (typeof MAINTENANCE_KINDS)[number];

/** A maintenance entry of one aircraft or one piece of gear (ticket 10; the table exists since version 2). */
export interface MaintenanceRow {
  id: number;
  aircraftId?: number;
  gearId?: number;
  /** Local date of the work, YYYY-MM-DD; the pilot may backdate it. */
  date: string;
  kind: MaintenanceKind;
  note: string;
  /** Optional free-text parts line. */
  parts?: string;
  /** An aircraft entry may link to one of its crashed flights; a link clears that crash from the aircraft's check. */
  flightId?: number;
  /** ISO time the entry was added (from the logbook clock). */
  at: string;
}

export class LogbookDb extends Dexie {
  settings!: EntityTable<SettingRow, 'key'>;
  aircraft!: EntityTable<AircraftRow, 'id'>;
  gear!: EntityTable<GearRow, 'id'>;
  flights!: EntityTable<FlightRow, 'id'>;
  maintenance!: EntityTable<MaintenanceRow, 'id'>;
  spots!: EntityTable<SpotRow, 'id'>;
  sessions!: EntityTable<SessionRow, 'id'>;
  weatherChecks!: EntityTable<WeatherCheckRow, 'id'>;
  packs!: EntityTable<PackRow, 'number'>;
  packNotes!: EntityTable<PackNoteRow, 'id'>;
  counters!: EntityTable<CounterRow, 'name'>;
  checklists!: EntityTable<ChecklistRow, 'mode'>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      settings: 'key',
    });
    this.version(2).stores({
      aircraft: '++id',
      gear: '++id',
      flights: '++id, aircraftId',
      maintenance: '++id, aircraftId, gearId',
    });
    this.version(3).stores({
      packs: 'number, chargeState, *fits',
      counters: 'name',
      flights: '++id, aircraftId, packId',
    });
    // Spots, sessions and the field-loop fields of a flight. Nothing to migrate: no flights existed before.
    this.version(4).stores({
      spots: '++id',
      sessions: '++id, spotId',
      flights: '++id, aircraftId, packId, sessionId',
    });
    // Ticket 06: checklists (customised lists, keyed by mode). Sessions gain an optional `preflight` snapshot, unindexed: nothing to migrate.
    this.version(5).stores({
      checklists: 'mode',
    });
    // Ticket 07. New optional fields on spots and sessions need no index or migration; weather checks are a
    // new table, indexed by session.
    this.version(6).stores({
      weatherChecks: '++id, sessionId',
    });
    // Ticket 09. Pack notes are a new table, indexed by pack. Packs gain optional `stateSince` and
    // `cycleHintAt`, unindexed: a pack without them counts from `addedAt` and hints at 150 cycles.
    this.version(7).stores({
      packNotes: '++id, packId',
    });
  }
}

/** Calls `listener` after any committed write to the named database, in this tab or another. */
export function onDatabaseChange(name: string, listener: () => void): () => void {
  const prefix = `idb://${name}/`;
  const handler = (parts: Record<string, unknown>) => {
    if (Object.keys(parts).some((key) => key.startsWith(prefix))) listener();
  };
  Dexie.on('storagemutated', handler);
  return () => Dexie.on('storagemutated').unsubscribe(handler);
}
