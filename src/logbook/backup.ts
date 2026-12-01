/**
 * Backup and restore: one JSON document written and read only by this module (not Dexie's format).
 *
 * EXTENDING BACKUP: a ticket that adds a Dexie table adds its name to BACKUP_TABLES below (one line) and a
 * round-trip fixture row for it to BACKUP_FIXTURES in `backup.test.ts`. The coverage test compares
 * BACKUP_TABLES with the live schema (`db.tables`) and fails until both are done. A change to the file's
 * shape itself bumps BACKUP_FORMAT and adds a step to FORMAT_UPGRADES.
 */
import type { LogbookDb } from './db';
import type { Clock, StorageStatus } from './index';

export const BACKUP_MARKER = 'drone-logbook-backup';
/** The backup file format version, independent of Dexie's schema version. */
export const BACKUP_FORMAT = 1;

/** Every table of the Dexie schema, in the order they are written. */
export const BACKUP_TABLES = ['settings', 'aircraft', 'gear', 'flights', 'maintenance', 'packs', 'packNotes', 'counters', 'spots', 'sessions', 'weatherChecks', 'checklists'] as const;
/** Tables added after format 1 first shipped: an older file without them restores as empty ones. */
const LATER_TABLES: readonly BackupTable[] = ['packNotes'];
export type BackupTable = (typeof BACKUP_TABLES)[number];

/** Settings that describe this device, not the logbook: never saved, never replaced by a restore. */
const DEVICE_LOCAL_SETTINGS = ['lastBackupAt'] as const;
const LAST_BACKUP_KEY = 'lastBackupAt';

/** Days after which flights newer than the last backup earn a nudge. */
export const NUDGE_DAYS = 7;
export const NUDGE_DAYS_UNPROTECTED = 3;

export interface BackupDocument {
  format: typeof BACKUP_MARKER;
  formatVersion: number;
  appVersion: string;
  /** ISO save time. */
  savedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

/** A refused file. The message is for the pilot. */
export class BackupError extends Error {
  constructor(
    message: string,
    readonly reason: 'not-a-backup' | 'corrupt' | 'newer-format' | 'flight-running',
  ) {
    super(message);
  }
}

/** `FORMAT_UPGRADES[n]` turns a format n document into format n + 1. Empty until format 2 ships. */
export const FORMAT_UPGRADES: Record<number, (doc: BackupDocument) => BackupDocument> = {};

/** Upgrades `doc` one format at a time up to `current`; a gap in the chain is an error. */
export function upgradeBackup(
  doc: BackupDocument,
  upgrades: Record<number, (doc: BackupDocument) => BackupDocument> = FORMAT_UPGRADES,
  current: number = BACKUP_FORMAT,
): BackupDocument {
  let out = doc;
  while (out.formatVersion < current) {
    const step = upgrades[out.formatVersion];
    if (!step) throw new BackupError('This backup is too old to read', 'corrupt');
    out = { ...step(out), formatVersion: out.formatVersion + 1 };
  }
  return out;
}

/** Parses and checks a backup file's text, upgrading it to the current format. Throws BackupError. */
export function parseBackup(text: string): BackupDocument {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError("That file isn't a DroneDesktop backup", 'not-a-backup');
  }
  const doc = raw as Partial<BackupDocument> | null;
  if (!doc || typeof doc !== 'object' || doc.format !== BACKUP_MARKER) {
    throw new BackupError("That file isn't a DroneDesktop backup", 'not-a-backup');
  }
  const { formatVersion } = doc;
  if (!Number.isInteger(formatVersion) || (formatVersion as number) < 1) {
    throw new BackupError('That backup file is damaged', 'corrupt');
  }
  if ((formatVersion as number) > BACKUP_FORMAT) {
    throw new BackupError('That backup is from a newer version of the app. Update the app first.', 'newer-format');
  }
  if (typeof doc.savedAt !== 'string' || Number.isNaN(Date.parse(doc.savedAt)) || !doc.tables || typeof doc.tables !== 'object') {
    throw new BackupError('That backup file is damaged', 'corrupt');
  }
  const upgraded = upgradeBackup(doc as BackupDocument);
  // a file saved before the table existed has none of its rows
  for (const name of LATER_TABLES) upgraded.tables[name] ??= [];
  for (const name of BACKUP_TABLES) {
    const rows = upgraded.tables[name];
    if (!Array.isArray(rows) || rows.some((row) => row === null || typeof row !== 'object' || Array.isArray(row))) {
      throw new BackupError('That backup file is damaged', 'corrupt');
    }
  }
  return upgraded;
}

export interface BackupFile {
  fileName: string;
  text: string;
  savedAt: string;
}

export interface BackupSummary {
  flights: number;
  aircraft: number;
  gear: number;
  packs: number;
  spots: number;
  /** Start of the newest flight, if any. */
  newestFlightAt?: string;
}

export interface RestorePreview {
  file: BackupSummary & { savedAt: string; appVersion: string };
  device: BackupSummary;
  /** The device holds a newer flight than the file: a restore would lose it. */
  deviceIsNewer: boolean;
}

export interface BackupStatus {
  /** ISO time of the last successful backup; undefined if never. */
  lastBackupAt?: string;
  storage: StorageStatus;
}

export interface BackupOptions {
  appVersion: string;
  storageStatus: () => Promise<StorageStatus>;
}

const pad = (n: number) => String(n).padStart(2, '0');

function summarise(tables: Record<string, Record<string, unknown>[]>): BackupSummary {
  const flights = tables.flights ?? [];
  const starts = flights.map((f) => f.startedAt).filter((s): s is string => typeof s === 'string');
  const newest = starts.sort().at(-1);
  return {
    flights: flights.length,
    aircraft: (tables.aircraft ?? []).length,
    gear: (tables.gear ?? []).length,
    packs: (tables.packs ?? []).length,
    spots: (tables.spots ?? []).length,
    ...(newest !== undefined && { newestFlightAt: newest }),
  };
}

/** ISO time of the last backup that counted; undefined if never. Reads `settings`. */
export async function lastBackupAt(db: LogbookDb): Promise<string | undefined> {
  const row = await db.settings.get(LAST_BACKUP_KEY);
  return typeof row?.value === 'string' ? row.value : undefined;
}

export function backupCommands(db: LogbookDb, clock: Clock, options: BackupOptions) {
  const readLast = () => lastBackupAt(db);

  const deviceTables = async () => {
    const out: Record<string, Record<string, unknown>[]> = {};
    for (const name of BACKUP_TABLES) out[name] = (await db.table(name).toArray()) as Record<string, unknown>[];
    out.settings = out.settings.filter((row) => !(DEVICE_LOCAL_SETTINGS as readonly string[]).includes(row.key as string));
    return out;
  };

  const flightRunning = async () => (await db.flights.filter((f) => f.endedAt === undefined && !f.stopMissed).count()) > 0;

  return {
    /** Builds the backup file: name, text and save time. It does not count as a backup until `markBackedUp`. */
    async createBackup(): Promise<BackupFile> {
      const now = clock.now();
      const savedAt = now.toISOString();
      const tables = await db.transaction('r', db.tables, deviceTables);
      const doc: BackupDocument = {
        format: BACKUP_MARKER,
        formatVersion: BACKUP_FORMAT,
        appVersion: options.appVersion,
        savedAt,
        tables,
      };
      const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const last = await readLast();
      const sameDay = last !== undefined && (() => {
        const l = new Date(last);
        return l.getFullYear() === now.getFullYear() && l.getMonth() === now.getMonth() && l.getDate() === now.getDate();
      })();
      const time = sameDay ? `-${pad(now.getHours())}${pad(now.getMinutes())}` : '';
      return { fileName: `drone-logbook-${day}${time}.txt`, text: JSON.stringify(doc), savedAt };
    },

    /** Call only after the save or share succeeded (or the download started). */
    async markBackedUp(): Promise<void> {
      await db.settings.put({ key: LAST_BACKUP_KEY, value: clock.now().toISOString() });
    },

    async backupStatus(): Promise<BackupStatus> {
      const last = await readLast();
      return { ...(last !== undefined && { lastBackupAt: last }), storage: await options.storageStatus() };
    },

    /** Whether the pilot has set up or recorded anything: the first-run restore offer shows until then. */
    async hasData(): Promise<boolean> {
      const counts = await Promise.all([db.aircraft, db.gear, db.flights, db.maintenance, db.packs, db.spots, db.sessions].map((t) => t.count()));
      return counts.some((n) => n > 0);
    },

    async flightRunning(): Promise<boolean> {
      return flightRunning();
    },

    /** Reads a backup file's text and compares it with this device. Throws BackupError; changes nothing. */
    async previewRestore(text: string): Promise<RestorePreview> {
      const doc = parseBackup(text);
      const device = summarise(await deviceTables());
      const file = summarise(doc.tables);
      const deviceIsNewer = device.newestFlightAt !== undefined && (file.newestFlightAt === undefined || device.newestFlightAt > file.newestFlightAt);
      return { file: { ...file, savedAt: doc.savedAt, appVersion: doc.appVersion }, device, deviceIsNewer };
    },

    /**
     * Replaces everything with the file's records in one transaction; on any failure nothing changes.
     * Refused while a flight runs. Device-local settings stay; Last backup becomes the file's save time.
     */
    async restoreBackup(text: string): Promise<void> {
      const doc = parseBackup(text);
      await db.transaction('rw', db.tables, async () => {
        if (await flightRunning()) throw new BackupError('Stop the running flight before restoring', 'flight-running');
        const kept = await db.settings.filter((row) => (DEVICE_LOCAL_SETTINGS as readonly string[]).includes(row.key)).toArray();
        for (const name of BACKUP_TABLES) await db.table(name).clear();
        for (const name of BACKUP_TABLES) {
          const rows = doc.tables[name].filter(
            (row) => name !== 'settings' || !(DEVICE_LOCAL_SETTINGS as readonly string[]).includes(row.key as string),
          );
          await db.table(name).bulkAdd(rows);
        }
        await db.settings.bulkPut(kept);
        await db.settings.put({ key: LAST_BACKUP_KEY, value: doc.savedAt });
      });
    },

    /**
     * Whether Today should nudge: flights newer than the last backup, and that backup (or, with none, the
     * oldest flight) is at least 7 days old, 3 when storage isn't protected.
     */
    async backupNudge(): Promise<boolean> {
      const starts = (await db.flights.toArray()).map((f) => f.startedAt).filter((s) => typeof s === 'string').sort();
      if (starts.length === 0) return false;
      const last = await readLast();
      if (last !== undefined && starts[starts.length - 1] <= last) return false;
      const since = last ?? starts[0];
      const days = (await options.storageStatus()) === 'protected' ? NUDGE_DAYS : NUDGE_DAYS_UNPROTECTED;
      return clock.now().getTime() - new Date(since).getTime() >= days * 86_400_000;
    },
  };
}
