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
}

export interface GearRow {
  id: number;
  name: string;
  category: GearCategory;
  note: string;
  retired: boolean;
  addedAt: string;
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
}

export const FLIGHT_MODES = ['recreational'] as const;
export type FlightMode = (typeof FLIGHT_MODES)[number];
export type SessionEndReason = 'end' | 'another-spot';

/** A named place the pilot flies from. */
export interface SpotRow {
  id: number;
  name: string;
  lat?: number;
  lon?: number;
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
  /** Version 5: the preflight check's snapshot; absent until the checklist is first opened. */
  preflight?: PreflightSnapshot;
}

/** The flight modes that have a checklist. Part 107 gets its UI in ticket 07; its checklist exists already. */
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
}

/** Named counters that only rise, e.g. `packNumber` holds the last pack number handed out. */
export interface CounterRow {
  name: string;
  value: number;
}

export interface MaintenanceRow {
  id: number;
  aircraftId?: number;
  gearId?: number;
}

export class LogbookDb extends Dexie {
  settings!: EntityTable<SettingRow, 'key'>;
  aircraft!: EntityTable<AircraftRow, 'id'>;
  gear!: EntityTable<GearRow, 'id'>;
  flights!: EntityTable<FlightRow, 'id'>;
  maintenance!: EntityTable<MaintenanceRow, 'id'>;
  spots!: EntityTable<SpotRow, 'id'>;
  sessions!: EntityTable<SessionRow, 'id'>;
  packs!: EntityTable<PackRow, 'number'>;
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
    // Checklists (customised lists, keyed by mode). Sessions gain an optional `preflight` snapshot, unindexed: nothing to migrate.
    this.version(5).stores({
      checklists: 'mode',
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
