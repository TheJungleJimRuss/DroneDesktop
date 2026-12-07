import { LogbookDb, onDatabaseChange } from './db';
import { aircraftGearCommands } from './aircraft-gear';
import { backupCommands } from './backup';
import { checklistCommands } from './checklists';
import { crashCommands } from './crashes';
import { exportCommands } from './export';
import { fieldCommands } from './field';
import { maintenanceCommands } from './maintenance';
import { flightCommands } from './flights';
import { defaultLocks, type Locks } from './locks';
import { packCommands } from './packs';
import { packHealthCommands } from './pack-health';
import { papersCommands } from './papers';
import { putAwayCommands } from './put-away';
import { sessionEndCommands } from './session-end';
import { statsCommands } from './stats';
import { automaticWrite, syncCommands } from './sync';
import { todayCommands } from './today';

export * from './aircraft-gear';
export * from './packs';
export * from './pack-health';
export * from './field';
export * from './session-end';
export * from './checklists';
export * from './crashes';
export * from './maintenance';
export * from './today';
export * from './papers';
export * from './flights';
export * from './stats';
export * from './put-away';
export { EXPORT_COLUMNS, PART_107_COLUMNS, csvField, type FlightExportFile, type FlightExportOptions } from './export';
export { BackupError, BACKUP_TABLES, BACKUP_FORMAT } from './backup';
export type { BackupFile, BackupStatus, RestorePreview, BackupSummary } from './backup';
export { memoryRemoteCopy, type DeviceKind, type RemoteCopy, type SyncAccount, type SyncedCopy } from './remote-copy';
export { MAX_SYNCED_BYTES } from './sync';
export { memoryLocks, type Locks } from './locks';
export type { SafetyCopies, SafetySlot, SyncChoice, SyncOptions, SyncQuestion, SyncRefusal, SyncResult, SyncStatus } from './sync';

/**
 * The logbook data module: the only way screens read or change logbook data (ADR 0001).
 * Screens call domain commands and queries here and never touch Dexie or its tables.
 */

/** Where time comes from. Tests inject a fixed clock; the app passes the real one. */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export type Theme = 'day' | 'night';

export interface Settings {
  theme: Theme;
}

const DEFAULT_SETTINGS: Settings = { theme: 'day' };

/** Whether the browser has promised not to evict this device's data. */
export type StorageStatus = 'protected' | 'not-protected' | 'unsupported';

/** The part of `navigator.storage` the logbook uses; `null` when the browser has none. */
export type PersistentStorage = Pick<StorageManager, 'persist' | 'persisted'> | null;

export interface LogbookOptions {
  clock: Clock;
  /** IndexedDB database name. Defaults to the app's database; tests pass a fresh one. */
  name?: string;
  /** Defaults to `navigator.storage` when the browser has it. */
  storage?: PersistentStorage;
  /** Written into backup files. */
  appVersion?: string;
  /** What sync coordinates tabs with. Defaults to the browser's Web Locks, or locks within this page without them. */
  locks?: Locks;
}

export type AircraftGearCommands = ReturnType<typeof aircraftGearCommands>;

export type PackCommands = ReturnType<typeof packCommands>;
export type PackHealthCommands = ReturnType<typeof packHealthCommands>;

export type FieldCommands = ReturnType<typeof fieldCommands>;

export type SessionEndCommands = ReturnType<typeof sessionEndCommands>;
export type BackupCommands = ReturnType<typeof backupCommands>;
export type ChecklistCommands = ReturnType<typeof checklistCommands>;
export type CrashCommands = ReturnType<typeof crashCommands>;
export type MaintenanceCommands = ReturnType<typeof maintenanceCommands>;
export type TodayCommands = ReturnType<typeof todayCommands>;
export type PapersCommands = ReturnType<typeof papersCommands>;
export type FlightCommands = ReturnType<typeof flightCommands>;
export type StatsCommands = ReturnType<typeof statsCommands>;
export type ExportCommands = ReturnType<typeof exportCommands>;
export type PutAwayCommands = ReturnType<typeof putAwayCommands>;
export type SyncCommands = ReturnType<typeof syncCommands>;

export interface Logbook
  extends AircraftGearCommands,
    PackCommands,
    PackHealthCommands,
    FieldCommands,
    SessionEndCommands,
    BackupCommands,
    ChecklistCommands,
    CrashCommands,
    MaintenanceCommands,
    TodayCommands,
    PapersCommands,
    FlightCommands,
    StatsCommands,
    ExportCommands,
    PutAwayCommands,
    SyncCommands {
  readonly schemaVersion: number;
  readonly clock: Clock;
  readSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  /** Calls `listener` after any change to the logbook (also from another tab). Returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  storageStatus(): Promise<StorageStatus>;
  /** Asks the browser to persist storage unless it already does, and returns the resulting status. */
  requestPersistence(): Promise<StorageStatus>;
  close(): void;
  /** Deletes the whole database. For tests and a future "erase everything". */
  delete(): Promise<void>;
}

export const LOGBOOK_DB_NAME = 'drone-logbook';

export async function openLogbook(options: LogbookOptions): Promise<Logbook> {
  const name = options.name ?? LOGBOOK_DB_NAME;
  const storage = options.storage !== undefined ? options.storage : defaultStorage();
  const db = new LogbookDb(name);
  await db.open();

  const status = async (): Promise<StorageStatus> => {
    if (!storage) return 'unsupported';
    return (await storage.persisted()) ? 'protected' : 'not-protected';
  };

  const sessionEnd = sessionEndCommands(db, options.clock);

  return {
    ...aircraftGearCommands(db, options.clock),
    ...packCommands(db, options.clock),
    ...packHealthCommands(db, options.clock),
    ...fieldCommands(db, options.clock),
    ...sessionEnd,
    // the app closes sessions by itself, which sync must not mistake for the pilot changing this device
    closeStale: () => automaticWrite(db, sessionEnd.closeStale),
    ...checklistCommands(db, options.clock),
    ...crashCommands(db, options.clock),
    ...maintenanceCommands(db, options.clock),
    ...todayCommands(db, options.clock),
    ...papersCommands(db, options.clock),
    ...flightCommands(db, options.clock),
    ...statsCommands(db, options.clock),
    ...exportCommands(db, options.clock),
    ...putAwayCommands(db, options.clock),
    ...syncCommands(db, options.clock, options.appVersion ?? 'dev', options.locks ?? defaultLocks()),
    ...backupCommands(db, options.clock, { appVersion: options.appVersion ?? 'dev', storageStatus: status }),
    schemaVersion: db.verno,
    clock: options.clock,

    async readSettings() {
      const rows = await db.settings.toArray();
      const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
      return { ...DEFAULT_SETTINGS, ...stored } as Settings;
    },

    async updateSettings(patch) {
      const rows = Object.entries(patch).map(([key, value]) => ({ key, value }));
      await db.settings.bulkPut(rows);
    },

    subscribe: (listener) => onDatabaseChange(name, listener),

    storageStatus: status,

    async requestPersistence() {
      if (!storage) return 'unsupported';
      if (await storage.persisted()) return 'protected';
      return (await storage.persist()) ? 'protected' : 'not-protected';
    },

    close: () => db.close(),
    delete: () => db.delete(),
  };
}

function defaultStorage(): PersistentStorage {
  const manager = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  return manager && typeof manager.persist === 'function' ? manager : null;
}
