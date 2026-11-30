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

export class LogbookDb extends Dexie {
  settings!: EntityTable<SettingRow, 'key'>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      settings: 'key',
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
