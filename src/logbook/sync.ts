/**
 * Sync: keeps this device's logbook and the synced copy the same (spec `docs/specs/device-sync.md`, ADR 0003).
 * The synced content is the backup document without the theme or any device-local setting.
 */
import Dexie from 'dexie';
import {
  BACKUP_FORMAT,
  BACKUP_MARKER,
  BACKUP_TABLES,
  BackupError,
  CHOSEN_COPY_KEY,
  isFlightRunning,
  REPLACED_KEY,
  parseBackup,
  readBackupTables,
  replaceTables,
  SAFETY_COPY_KEY,
  summarise,
  SYNC_AUTO_KEY,
  SYNC_DEVICE_KEY,
  SYNC_ON_KEY,
  SYNC_STATE_KEY,
  type BackupDocument,
  type BackupFile,
  type BackupSummary,
  type TableRows,
} from './backup';
import type { LogbookDb } from './db';
import type { Clock } from './index';
import type { Locks } from './locks';
import type { DeviceKind, RemoteCopy, SyncedCopy } from './remote-copy';

/** Settings that stay per device although backup files carry them. */
const UNSYNCED_SETTINGS: readonly string[] = ['theme'];

/** The pilot's answer to a question: which side to keep, for the synced copy revision they were shown. */
export interface SyncChoice {
  keep: 'device' | 'synced';
  revision: number;
}

export interface SyncOptions {
  /** The kind of device this is, written with the synced copy. */
  device: DeviceKind;
  /** Ignored (the question is asked again) if the synced copy has moved since. */
  choice?: SyncChoice;
  /**
   * Asked as the incoming data is about to replace this device's; false leaves the device as it was (`held`), e.g.
   * while the pilot has a form open. Sending is not affected.
   */
  mayApply?(): boolean;
}

/** Both sides of a replacement, for the pilot to compare. */
export interface SyncQuestion {
  /** First sync of a device with data (`keep: 'synced'` only), or both sides changed. */
  outcome: 'confirm-replace' | 'conflict';
  /** Goes back in `SyncChoice.revision`. */
  revision: number;
  synced: BackupSummary & { writtenAt: string; device: DeviceKind };
  device: BackupSummary;
}

export type SyncRefusal =
  /** The synced copy was written by a newer app: update this one. */
  | 'newer-format'
  /** This logbook is over MAX_SYNCED_BYTES compressed. */
  | 'too-large'
  /** The synced copy can't be read. */
  | 'corrupt';

export type SyncResult =
  | { outcome: 'nothing' }
  | { outcome: 'sent' }
  | { outcome: 'applied' }
  | { outcome: 'flight-running' }
  /** There is something to apply, but `mayApply` said not now, or (`elsewhere`) another tab holds. */
  | { outcome: 'held'; elsewhere?: true }
  | { outcome: 'refused'; reason: SyncRefusal }
  | SyncQuestion;

/** A Firestore document holds 1 MiB; this leaves room beside the content. */
export const MAX_SYNCED_BYTES = 900_000;
const ATTEMPTS = 3;
/** One side moved under a sync, so it has to look again. */
const MOVED = 'moved';
/** Thrown to roll an apply back. */
const HELD = new Error('Not ready to apply');

export interface SyncStatus {
  /** ISO time this device last sent or applied; undefined if never synced. */
  lastSyncAt?: string;
}

/** What this device remembers of its last sync, in one device-local settings row. */
interface SyncState {
  revision: number;
  writtenAt: string;
  /** Hash of the synced content at that moment. */
  hash: string;
  syncedAt: string;
}

interface SafetyCopy {
  /** A backup file's text. */
  text: string;
  savedAt: string;
}

/** `chosen`: discarded by the pilot's choice. `routine`: replaced by an update (or by bringing a copy back). */
export type SafetySlot = 'chosen' | 'routine';
export type SafetyCopies = Partial<Record<SafetySlot, BackupFile>>;

const SLOTS: Record<SafetySlot, { key: string; file: string }> = {
  chosen: { key: CHOSEN_COPY_KEY, file: 'drone-logbook-discarded-copy' },
  routine: { key: SAFETY_COPY_KEY, file: 'drone-logbook-safety-copy' },
};

const pad = (n: number) => String(n).padStart(2, '0');

const holdsAnything = (tables: TableRows) => Object.values(tables).some((rows) => rows.length > 0);

const syncContent = (tables: TableRows): TableRows => ({
  ...tables,
  settings: (tables.settings ?? []).filter((row) => !UNSYNCED_SETTINGS.includes(row.key as string)),
});

const sortKeys = (_key: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value;

/** The rows alone: not the save time or app version, and not empty tables (a later table must not look like a change). */
const canonical = (tables: TableRows) =>
  JSON.stringify(Object.fromEntries(Object.entries(tables).filter(([, rows]) => rows.length > 0)), sortKeys);

async function contentHash(tables: TableRows): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(tables)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function pipe(data: BodyInit, through: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const stream = new Response(data).body!.pipeThrough(through);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const gzip = (text: string) => pipe(text, new CompressionStream('gzip'));
const gunzip = async (bytes: Uint8Array) => new TextDecoder().decode(await pipe(bytes.slice(), new DecompressionStream('gzip')));

/** Content hashes either side of what the app changed by itself, in one device-local settings row. */
interface AutomaticChange {
  from: string;
  to: string;
}

/**
 * Runs a write the app makes on its own (a stale close) and remembers it, so that on its own it never counts as the
 * pilot changing this device: it is still sent, but a newer synced copy replaces it without a question (the app will
 * make it again if it still applies). Does nothing extra on a device that has never synced.
 */
export async function automaticWrite<T>(db: LogbookDb, write: () => Promise<T>): Promise<T> {
  if (!(await db.settings.get(SYNC_STATE_KEY))) return write();
  return db.transaction('rw', db.tables, async () => {
    const before = syncContent(await readBackupTables(db));
    const result = await write();
    const after = syncContent(await readBackupTables(db));
    if (canonical(before) === canonical(after)) return result;
    // waitFor keeps the transaction open while hashing, so no sync can see the write without its record
    const [from, to] = await Dexie.waitFor(Promise.all([contentHash(before), contentHash(after)]));
    const earlier = (await db.settings.get(SYNC_AUTO_KEY))?.value as AutomaticChange | undefined;
    // two in a row count from before the first
    await db.settings.put({ key: SYNC_AUTO_KEY, value: { from: earlier?.to === from ? earlier.from : from, to } satisfies AutomaticChange });
    return result;
  });
}

/** The synced content of a copy, or why it can't be used by an app at database version `schema`. */
async function readContent(content: Uint8Array, schema: number): Promise<TableRows | SyncRefusal> {
  try {
    const text = await gunzip(content);
    // first: a newer version may have changed what a valid document looks like
    if ((JSON.parse(text) as Partial<BackupDocument> | null)?.schemaVersion! > schema) return 'newer-format';
    const { tables } = parseBackup(text);
    // An unknown table is a newer app's: applying here would drop it, and the next send would erase it.
    if (Object.keys(tables).some((name) => !(BACKUP_TABLES as readonly string[]).includes(name))) return 'newer-format';
    return syncContent(tables);
  } catch (error) {
    return error instanceof BackupError && error.reason === 'newer-format' ? 'newer-format' : 'corrupt';
  }
}

/** What a sync decides on, all read at one moment. */
interface Snapshot {
  tables: TableRows;
  state: SyncState | undefined;
  auto: AutomaticChange | undefined;
}

export function syncCommands(db: LogbookDb, clock: Clock, appVersion: string, locks: Locks) {
  const readState = async () => (await db.settings.get(SYNC_STATE_KEY))?.value as SyncState | undefined;

  /** Undefined while a flight runs. */
  const look = (): Promise<Snapshot | undefined> =>
    db.transaction('r', db.tables, async () => {
      if (await isFlightRunning(db)) return undefined;
      return {
        tables: syncContent(await readBackupTables(db)),
        state: await readState(),
        auto: (await db.settings.get(SYNC_AUTO_KEY))?.value as AutomaticChange | undefined,
      };
    });

  /**
   * What stops a sync acting on `seen`: a flight that has started, or a device that has moved on, in this tab or
   * another. Call inside a transaction.
   */
  async function overtaken(seen: Snapshot): Promise<SyncResult | typeof MOVED | undefined> {
    if (await isFlightRunning(db)) return { outcome: 'flight-running' };
    const state = await readState();
    const same =
      JSON.stringify(state) === JSON.stringify(seen.state) && canonical(syncContent(await readBackupTables(db))) === canonical(seen.tables);
    return same ? undefined : MOVED;
  }
  const saveState = (copy: SyncedCopy, hash: string) =>
    db.settings.put({
      key: SYNC_STATE_KEY,
      value: { revision: copy.revision, writtenAt: copy.writtenAt, hash, syncedAt: clock.now().toISOString() } satisfies SyncState,
    });

  const document = (tables: TableRows): BackupDocument => ({
    format: BACKUP_MARKER,
    formatVersion: BACKUP_FORMAT,
    appVersion,
    schemaVersion: db.verno,
    savedAt: clock.now().toISOString(),
    tables,
  });

  const readWriter = async () => (await db.settings.get(SYNC_DEVICE_KEY))?.value as string | undefined;
  /** This device's name in the synced copy: made once, kept before anything is first written under it. */
  const writerId = () =>
    db.transaction('rw', db.settings, async () => {
      const kept = await readWriter();
      if (kept) return kept;
      const made = crypto.randomUUID();
      await db.settings.put({ key: SYNC_DEVICE_KEY, value: made });
      return made;
    });

  async function send(
    remote: RemoteCopy,
    options: SyncOptions,
    seen: Snapshot,
    hash: string,
    current: SyncedCopy | null,
  ): Promise<SyncResult | typeof MOVED> {
    const content = await gzip(JSON.stringify(document(seen.tables)));
    if (content.byteLength > MAX_SYNCED_BYTES) return { outcome: 'refused', reason: 'too-large' };
    const copy: SyncedCopy = {
      revision: (current?.revision ?? 0) + 1,
      writtenAt: clock.now().toISOString(),
      device: options.device,
      writer: await writerId(),
      content,
    };
    // looked at again as near the write as can be
    const stop = await db.transaction('r', db.tables, () => overtaken(seen));
    if (stop) return stop;
    if (!(await remote.write(copy, current?.revision ?? null))) return MOVED;
    await saveState(copy, hash);
    return { outcome: 'sent' };
  }

  const readSafetyCopy = async (slot: SafetySlot) => (await db.settings.get(SLOTS[slot].key))?.value as SafetyCopy | undefined;

  /** Keeps what the device holds (theme included, as a backup file would) before it is replaced. */
  async function saveSafetyCopy(slot: SafetySlot): Promise<void> {
    const tables = await readBackupTables(db);
    if (!holdsAnything(syncContent(tables))) return; // nothing to lose, and an older safety copy stays
    const doc = document(tables);
    await db.settings.put({ key: SLOTS[slot].key, value: { text: JSON.stringify(doc), savedAt: doc.savedAt } satisfies SafetyCopy });
  }

  async function safetyFile(slot: SafetySlot): Promise<BackupFile | undefined> {
    const kept = await readSafetyCopy(slot);
    if (!kept) return undefined;
    const at = new Date(kept.savedAt);
    const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
    return { fileName: `${SLOTS[slot].file}-${day}-${pad(at.getHours())}${pad(at.getMinutes())}.txt`, ...kept };
  }

  /**
   * Replaces the logbook with `incoming`, saving the safety copy first, all in one transaction. Does nothing if a
   * flight has started, or the device has moved on, since the sync looked, or if `mayApply` says no.
   */
  const holdPrefix = `${db.name}:hold:`;
  const ownHold = holdPrefix + crypto.randomUUID();
  const holdsElsewhere = async () => (await locks.held()).filter((name) => name.startsWith(holdPrefix) && name !== ownHold);

  async function apply(
    copy: SyncedCopy,
    incoming: TableRows,
    seen: Snapshot,
    options: SyncOptions,
    slot: SafetySlot,
  ): Promise<SyncResult | typeof MOVED> {
    const hash = await contentHash(incoming);
    try {
      return await db.transaction('rw', db.tables, async (): Promise<SyncResult | typeof MOVED> => {
        const stop = await overtaken(seen);
        if (stop) return stop;
        // another tab's open input counts even against the pilot's own answer here: this tap cannot see it
        if ((await Dexie.waitFor(holdsElsewhere())).length > 0) return { outcome: 'held', elsewhere: true };
        await saveSafetyCopy(slot);
        await replaceTables(db, incoming, UNSYNCED_SETTINGS);
        await saveState(copy, hash);
        // asked last, as near the commit as can be: a form may have opened while the above was written
        if (options.mayApply?.() === false) throw HELD;
        return { outcome: 'applied' };
      });
    } catch (error) {
      if (error === HELD) return { outcome: 'held' };
      throw error;
    }
  }

  /** One look at both sides, and the step the spec's change table calls for. */
  async function round(remote: RemoteCopy, options: SyncOptions): Promise<SyncResult | typeof MOVED> {
    const seen = await look();
    if (!seen) return { outcome: 'flight-running' };
    const { tables, state, auto } = seen;
    const hash = await contentHash(tables);
    const copy = await remote.read();
    // An empty device sends nothing, so an empty synced copy can never be offered in place of a real logbook.
    if (!copy) return holdsAnything(tables) ? send(remote, options, seen, hash, null) : { outcome: 'nothing' };

    // A never-synced device has "changed" if it holds anything at all.
    const changed = state ? hash !== state.hash : holdsAnything(tables);
    if (state && state.revision === copy.revision && state.writtenAt === copy.writtenAt) {
      return changed ? send(remote, options, seen, hash, copy) : { outcome: 'nothing' };
    }
    // Against a newer copy, only the pilot's changes are worth a question.
    const pilotChanged = changed && !(auto && auto.from === state?.hash && auto.to === hash);

    const incoming = await readContent(copy.content, db.verno);
    if (typeof incoming === 'string') return { outcome: 'refused', reason: incoming };
    if ((await contentHash(incoming)) === hash) {
      await saveState(copy, hash);
      return { outcome: 'nothing' };
    }
    // Written here, though the reply never arrived: nobody else has written since, so there is nothing to take in.
    if (copy.writer === (await readWriter())) return send(remote, options, seen, hash, copy);
    const choice = options.choice?.revision === copy.revision ? options.choice : undefined;
    if (choice?.keep === 'synced') return apply(copy, incoming, seen, options, 'chosen');
    if (!pilotChanged) return apply(copy, incoming, seen, options, 'routine');

    if (choice?.keep === 'device' && state) return send(remote, options, seen, hash, copy);
    return {
      outcome: state ? 'conflict' : 'confirm-replace',
      revision: copy.revision,
      synced: { ...summarise(incoming), writtenAt: copy.writtenAt, device: copy.device },
      device: summarise(tables),
    };
  }

  return {
    /**
     * Syncs once: sends, applies, does nothing, or returns a question and changes nothing. One tab at a time; if
     * either side moves meanwhile it looks again. Rejects when the remote copy can't be reached.
     */
    syncNow(remote: RemoteCopy, options: SyncOptions): Promise<SyncResult> {
      return locks.request(`${db.name}:sync`, async () => {
        for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
          const result = await round(remote, options);
          if (result !== MOVED) return result;
        }
        throw new Error('The synced copy kept changing');
      });
    },

    /**
     * Tells other tabs that this one has input or a sheet open, so none of them applies a synced copy over it.
     * Returns the release; closing the tab releases too.
     */
    holdIncoming(): () => void {
      let release!: () => void;
      const gone = new Promise<void>((resolve) => (release = resolve));
      void locks.request(ownHold, () => gone);
      return release;
    },

    /** Resolves once every hold another tab has right now is released. */
    async otherTabsLetGo(): Promise<void> {
      for (const name of await holdsElsewhere()) await locks.request(name, async () => {});
    },

    /** Changes whenever the whole logbook is replaced (sync, a safety copy, a restore), in any tab. */
    async replacedMark(): Promise<string | undefined> {
      return (await db.settings.get(REPLACED_KEY))?.value as string | undefined;
    },

    /** Whether the pilot has turned sync on for this device. */
    async syncEnabled(): Promise<boolean> {
      return (await db.settings.get(SYNC_ON_KEY))?.value === true;
    },

    async setSyncEnabled(on: boolean): Promise<void> {
      await db.settings.put({ key: SYNC_ON_KEY, value: on });
    },

    async syncStatus(): Promise<SyncStatus> {
      const state = await readState();
      return state ? { lastSyncAt: state.syncedAt } : {};
    },

    /** The logbooks kept from before replacements, as backup files; a slot with none is absent. */
    async safetyCopies(): Promise<SafetyCopies> {
      const [chosen, routine] = await Promise.all([safetyFile('chosen'), safetyFile('routine')]);
      return { ...(chosen && { chosen }), ...(routine && { routine }) };
    },

    /**
     * Brings a safety copy back. What it replaces becomes the routine copy: the chosen one is never written here, so
     * only another choice can overwrite it. Theme and Last backup stay. The next sync sends it. Refused
     * (BackupError) while a flight runs.
     */
    async restoreSafetyCopy(slot: SafetySlot): Promise<void> {
      await db.transaction('rw', db.tables, async () => {
        const kept = await readSafetyCopy(slot);
        if (!kept) throw new Error('There is no safety copy');
        if (await isFlightRunning(db)) throw new BackupError('Stop the running flight before restoring', 'flight-running');
        const doc = parseBackup(kept.text);
        await saveSafetyCopy('routine');
        await replaceTables(db, doc.tables, UNSYNCED_SETTINGS);
      });
    },
  };
}
