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
