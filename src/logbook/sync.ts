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
  SYNC_ACCOUNT_KEY,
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
import type { DeviceKind, RemoteCopy, SyncAccount, SyncedCopy } from './remote-copy';

/** Settings that stay per device although backup files carry them. */
const UNSYNCED_SETTINGS: readonly string[] = ['theme'];

/** The pilot's answer to a question: which side to keep, for the synced copy revision they were shown. */
export interface SyncChoice {
  keep: 'device' | 'synced';
  revision: number;
  /** The account of the copy they were shown. */
  account?: string;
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
  /**
   * For a run on behalf of whoever is signed in: `signOutCount()` as it was before the account was asked for. The run
   * then sends and applies nothing (`stopped`) once the pilot has signed out, or the recorded account is not the
   * remote's, in this tab or another.
   */
  since?: number;
}

/** What a question shows and what its answer must carry back. */
interface Asked {
  /** Goes back in `SyncChoice.revision`. */
  revision: number;
  /** Goes back in `SyncChoice.account`. */
  account?: string;
  device: BackupSummary;
}

/** Something only the pilot can decide. */
export type SyncQuestion =
  /** Both sides of a replacement: first sync of a device with data (`keep: 'synced'` only), or both sides changed. */
  | (Asked & { outcome: 'confirm-replace' | 'conflict'; synced: BackupSummary & { writtenAt: string; device: DeviceKind } })
  /** This device has synced with another account, and this one has no copy: send it there? (`keep: 'device'` only) */
  | (Asked & { outcome: 'confirm-send' });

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
  /** The run, or the answer it carried, was for an account that is no longer the one signed in. Nothing was done. */
  | { outcome: 'stopped' }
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
  /** Whose synced copy it was; for any other account this device has never synced. */
  account?: string;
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

/** Whether a synced copy as read has the shape of one; what the content holds is checked when it is opened. */
function wellFormed({ revision, writtenAt, device, writer, content }: SyncedCopy): boolean {
  return (
    Number.isInteger(revision) &&
    revision > 0 &&
    typeof writtenAt === 'string' &&
    !Number.isNaN(Date.parse(writtenAt)) &&
    (device === 'phone' || device === 'computer') &&
    typeof writer === 'string' &&
    content instanceof Uint8Array &&
    content.byteLength > 0
  );
}

/** The signed-in account and how often this device has signed out, in one device-local settings row. */
interface SignIn {
  account?: SyncAccount;
  signOuts: number;
}

/** This device's name in one account's synced copy, in a device-local settings row. */
interface Writer {
  account?: string;
  id: string;
}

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
  const readSignIn = async (): Promise<SignIn> => ((await db.settings.get(SYNC_ACCOUNT_KEY))?.value as SignIn | undefined) ?? { signOuts: 0 };

  /** Whether the account this run is for is no longer the signed-in one. */
  async function signedAway(remote: RemoteCopy, { since }: SyncOptions): Promise<boolean> {
    if (since === undefined) return false;
    const { account, signOuts } = await readSignIn();
    return signOuts !== since || account?.id !== remote.account;
  }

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
  /** Records a sync with `account`, and forgets this device's name in any other account's copy. */
  const saveState = (copy: SyncedCopy, hash: string, account: string | undefined) =>
    db.transaction('rw', db.settings, async () => {
      await db.settings.put({
        key: SYNC_STATE_KEY,
        value: { account, revision: copy.revision, writtenAt: copy.writtenAt, hash, syncedAt: clock.now().toISOString() } satisfies SyncState,
      });
      const writer = await readWriter();
      if (writer && writer.account !== account) await db.settings.delete(SYNC_DEVICE_KEY);
    });

  const document = (tables: TableRows): BackupDocument => ({
    format: BACKUP_MARKER,
    formatVersion: BACKUP_FORMAT,
    appVersion,
    schemaVersion: db.verno,
    savedAt: clock.now().toISOString(),
    tables,
  });

  const readWriter = async () => (await db.settings.get(SYNC_DEVICE_KEY))?.value as Writer | undefined;
  /**
   * This device's name in an account's synced copy, kept before anything is first written under it. It lasts only
   * while the device stays with that account: a copy it wrote there before switching away must not be taken for one
   * it may write over.
   */
  const writerId = (account: string | undefined) =>
    db.transaction('rw', db.settings, async () => {
      const kept = await readWriter();
      if (kept && kept.account === account) return kept.id;
      const made: Writer = { account, id: crypto.randomUUID() };
      await db.settings.put({ key: SYNC_DEVICE_KEY, value: made });
      return made.id;
    });
  const wroteIt = async (copy: SyncedCopy, account: string | undefined) => {
    const writer = await readWriter();
    return writer !== undefined && writer.account === account && writer.id === copy.writer;
  };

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
      writer: await writerId(remote.account),
      content,
    };
    // looked at again as near the write as can be
    const stop = await db.transaction('r', db.tables, async () =>
      (await signedAway(remote, options)) ? ({ outcome: 'stopped' } as const) : overtaken(seen),
    );
    if (stop) return stop;
    if (!(await remote.write(copy, current?.revision ?? null))) return MOVED;
    await saveState(copy, hash, remote.account);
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
    remote: RemoteCopy,
    copy: SyncedCopy,
    incoming: TableRows,
    seen: Snapshot,
    options: SyncOptions,
    slot: SafetySlot,
  ): Promise<SyncResult | typeof MOVED> {
    const hash = await contentHash(incoming);
    try {
      return await db.transaction('rw', db.tables, async (): Promise<SyncResult | typeof MOVED> => {
        if (await signedAway(remote, options)) return { outcome: 'stopped' };
        const stop = await overtaken(seen);
        if (stop) return stop;
        // another tab's open input counts even against the pilot's own answer here: this tap cannot see it
        if ((await Dexie.waitFor(holdsElsewhere())).length > 0) return { outcome: 'held', elsewhere: true };
        await saveSafetyCopy(slot);
        await replaceTables(db, incoming, UNSYNCED_SETTINGS);
        await saveState(copy, hash, remote.account);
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
    const { tables, auto } = seen;
    const { account } = remote;
    // an answer is only ever for the copy the pilot was shown
    if (options.choice && options.choice.account !== account) return { outcome: 'stopped' };
    // another account's record counts for nothing: to this one the device has never synced
    const state = seen.state?.account === account ? seen.state : undefined;
    const hash = await contentHash(tables);
    const copy = await remote.read();
    if (copy && !wellFormed(copy)) return { outcome: 'refused', reason: 'corrupt' };
    if (!copy) {
      // An empty device sends nothing, so an empty synced copy can never be offered in place of a real logbook.
      if (!holdsAnything(tables)) return { outcome: 'nothing' };
      // The logbook has been with another account (a send whose reply was lost counts): not on to this one unasked.
      const elsewhere = [seen.state, await readWriter()].some((record) => record !== undefined && record.account !== account);
      const yes = options.choice?.keep === 'device' && options.choice.revision === 0;
      if (!elsewhere || yes) return send(remote, options, seen, hash, null);
      return { outcome: 'confirm-send', revision: 0, ...(account !== undefined && { account }), device: summarise(tables) };
    }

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
      await saveState(copy, hash, account);
      return { outcome: 'nothing' };
    }
    // Written here, though the reply never arrived: nobody else has written since, so there is nothing to take in.
    if (await wroteIt(copy, account)) return send(remote, options, seen, hash, copy);
    const choice = options.choice?.revision === copy.revision ? options.choice : undefined;
    if (choice?.keep === 'synced') return apply(remote, copy, incoming, seen, options, 'chosen');
    if (!pilotChanged) return apply(remote, copy, incoming, seen, options, 'routine');

    if (choice?.keep === 'device' && state) return send(remote, options, seen, hash, copy);
    return {
      outcome: state ? 'conflict' : 'confirm-replace',
      revision: copy.revision,
      ...(account !== undefined && { account }),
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

    /** With `account`, what another account's sync left behind doesn't count. */
    async syncStatus(account?: string): Promise<SyncStatus> {
      const state = await readState();
      return state && (account === undefined || state.account === account) ? { lastSyncAt: state.syncedAt } : {};
    },

    /** The account sync was last signed in with on this device, to show offline; undefined once signed out. */
    async syncAccount(): Promise<SyncAccount | undefined> {
      return (await readSignIn()).account;
    },

    /** Records the signed-in account; undefined is a sign-out. */
    async setSyncAccount(account: SyncAccount | undefined): Promise<void> {
      await db.transaction('rw', db.settings, async () => {
        const { signOuts } = await readSignIn();
        const value: SignIn = account ? { account: { id: account.id, email: account.email }, signOuts } : { signOuts: signOuts + 1 };
        await db.settings.put({ key: SYNC_ACCOUNT_KEY, value });
      });
    },

    /** How often this device has signed out; see `SyncOptions.since`. */
    async signOutCount(): Promise<number> {
      return (await readSignIn()).signOuts;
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
