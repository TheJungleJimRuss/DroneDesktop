import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { LogbookDb } from './db';
import { BACKUP_FORMAT, BACKUP_MARKER, BACKUP_TABLES, BackupError, parseBackup, upgradeBackup, type BackupDocument } from './backup';
import { openLogbook, type Logbook, type StorageStatus } from './index';

// Local-time constructor so file-name checks hold in any time zone.
let now = new Date(2026, 10, 30, 9, 5);
const clock = { now: () => now };
let opened: Logbook[] = [];
let n = 0;
let currentName = '';

async function fresh(status: StorageStatus = 'protected'): Promise<Logbook> {
  now = new Date(2026, 10, 30, 9, 5);
  currentName = `test-backup-${++n}`;
  const storage = status === 'unsupported' ? null : { persist: async () => true, persisted: async () => status === 'protected' };
  const logbook = await openLogbook({ name: currentName, clock, storage, appVersion: '9.9.9' });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** One row per table. A later ticket that adds a table adds its fixture here (and its name to BACKUP_TABLES). */
const BACKUP_FIXTURES: Record<string, Record<string, unknown>> = {
  settings: { key: 'theme', value: 'night' }, // the papers row (key 'papers') is a settings row too; papers.test.ts covers it
  aircraft: { id: 1, name: 'Nazgul', kind: 'fpv', note: '', retired: false, addedAt: '2026-11-01T00:00:00.000Z', registrationNumber: 'FA1', registrationExpiresOn: '2027-01-01', ridMethod: 'module', ridModuleId: 1 },
  gear: { id: 1, name: 'Radio', category: 'rid-module', note: '', retired: false, addedAt: '2026-11-01T00:00:00.000Z', serial: 'SN-1' },
  flights: {
    id: 1, aircraftId: 1, packId: 1, sessionId: 1, startedAt: '2026-11-20T10:00:00.000Z', endedAt: '2026-11-20T10:05:00.000Z',
    crash: true, note: 'windy', startedOn: 'charged',
    accident: true, reportedOn: '2026-11-22', reportRef: 'DZ-1', aircraftCheckedAt: '2026-11-21T08:00:00.000Z', packCheckedAt: '2026-11-21T08:01:00.000Z',
    registrationNumber: 'FA1', ridMethod: 'module', ridModuleSerial: 'SN-1',
  },
  maintenance: { id: 1, aircraftId: 1, date: '2026-11-21', kind: 'repair', note: 'New arm', parts: '1x arm', flightId: 1, at: '2026-11-21T08:00:00.000Z' },
  packs: { number: 1, chargeState: 'used', cells: 6, capacity: 1300, cycles: 2, fits: [1], addedAt: '2026-11-01T00:00:00.000Z', stateSince: '2026-11-20T10:05:00.000Z', cycleHintAt: 200 },
  packNotes: { id: 1, packId: 1, at: '2026-11-21T08:00:00.000Z', kind: 'puffed', text: 'Swollen at the corner' },
  counters: { name: 'packNumber', value: 1 },
  spots: { id: 1, name: 'Field', lat: 1.5, lon: 2.5, addedAt: '2026-11-01T00:00:00.000Z', metar: 'KDEN', fria: true },
  sessions: {
    id: 1,
    spotId: 1,
    mode: 'part107',
    startedAt: '2026-11-20T09:55:00.000Z',
    endedAt: '2026-11-20T10:10:00.000Z',
    endReason: 'end',
    authorization: 'LAANC 1234',
    purpose: 'Roof survey',
    preflight: {
      mode: 'part107',
      items: [{ id: 1, text: 'Props tight', tickedAt: '2026-11-20T09:56:00.000Z' }, { id: 2, text: 'Remote ID on' }],
      openedAt: '2026-11-20T09:56:00.000Z',
      passedAt: '2026-11-20T09:57:00.000Z',
    },
  },
  weatherChecks: { id: 1, sessionId: 1, at: '2026-11-20T09:50:00.000Z', wind: 'light', gusty: true, visibility: '3sm-or-more' },
  checklists: { mode: 'recreational', items: [{ id: 3, text: 'Check the wind sock' }], nextId: 4 },
};

const RUNNING = { ...BACKUP_FIXTURES, flights: { ...BACKUP_FIXTURES.flights, endedAt: undefined } };

async function seed(rows = BACKUP_FIXTURES) {
  const db = new LogbookDb(currentName);
  for (const name of BACKUP_TABLES) await db.table(name).put(rows[name]);
  db.close();
}

async function dump(): Promise<Record<string, unknown[]>> {
  const db = new LogbookDb(currentName);
  const out: Record<string, unknown[]> = {};
  for (const name of BACKUP_TABLES) out[name] = await db.table(name).toArray();
  db.close();
  return out;
}

const emptyTables = () => Object.fromEntries(BACKUP_TABLES.map((t) => [t, [] as unknown[]]));
const goodFile = (patch: Record<string, unknown> = {}) =>
  JSON.stringify({ format: BACKUP_MARKER, formatVersion: 1, appVersion: '1', savedAt: '2026-11-01T00:00:00.000Z', tables: emptyTables(), ...patch });

describe('backup coverage', () => {
  it('lists every table of the live schema, and has a fixture for each', async () => {
    const db = new LogbookDb('test-backup-schema');
    expect(db.tables.map((t) => t.name).sort()).toEqual([...BACKUP_TABLES].sort());
    expect(Object.keys(BACKUP_FIXTURES).sort()).toEqual([...BACKUP_TABLES].sort());
    db.close();
    await db.delete();
  });
});

describe('round trip', () => {
  it('restores every table identically onto an empty device', async () => {
    const a = await fresh();
    await seed();
    const before = await dump();
    const file = await a.createBackup();
    await a.delete();
    opened = [];

    const b = await fresh();
    await b.restoreBackup(file.text);
    const after = await dump();
    // device-local rows aren't copied: the last-backup date becomes the file's save time, and the device notes
    // that its logbook was replaced
    expect(after.settings).toContainEqual({ key: 'lastBackupAt', value: file.savedAt });
    after.settings = after.settings.filter((r) => !['lastBackupAt', 'replacedMark'].includes((r as { key: string }).key));
    for (const name of BACKUP_TABLES) {
      expect(after[name], name).toEqual(before[name]);
      expect(after[name], name).not.toHaveLength(0);
    }
  });

  it('writes the marker, versions and save time, and keeps a running flight running', async () => {
    const a = await fresh();
    await seed(RUNNING);
    const file = await a.createBackup();
    const doc = JSON.parse(file.text) as BackupDocument;
    expect(doc).toMatchObject({ format: BACKUP_MARKER, formatVersion: BACKUP_FORMAT, appVersion: '9.9.9', savedAt: now.toISOString() });
    expect(doc.tables.flights[0].endedAt).toBeUndefined();
    await a.delete();
    opened = [];
    const b = await fresh();
    await b.restoreBackup(file.text);
    expect(await b.flightRunning()).toBe(true);
  });

  it('replaces what was on the device, leaving none of it', async () => {
    const logbook = await fresh();
    await seed();
    const file = await logbook.createBackup();
    const db = new LogbookDb(currentName);
    await db.aircraft.add({ name: 'Extra' } as never);
    db.close();
    await logbook.restoreBackup(file.text);
    expect((await dump()).aircraft).toEqual([BACKUP_FIXTURES.aircraft]);
  });

  it('restores a file saved before pack notes existed, with no notes', async () => {
    const logbook = await fresh();
    await seed();
    const { packNotes: _notes, ...tables } = emptyTables();
    await logbook.restoreBackup(goodFile({ tables }));
    expect((await dump()).packNotes).toEqual([]);
  });

  it('leaves the device-local last-backup date out of the file', async () => {
    const logbook = await fresh();
    await logbook.markBackedUp();
    const doc = JSON.parse((await logbook.createBackup()).text) as BackupDocument;
    expect(doc.tables.settings.map((r) => r.key)).not.toContain('lastBackupAt');
  });
});

describe('file name and last backup', () => {
  it('names the file by date, and adds the time for a second save the same day', async () => {
    const logbook = await fresh();
    expect((await logbook.createBackup()).fileName).toBe('drone-logbook-2026-11-30.txt');
    await logbook.markBackedUp();
    now = new Date(2026, 10, 30, 14, 30);
    expect((await logbook.createBackup()).fileName).toBe('drone-logbook-2026-11-30-1430.txt');
    now = new Date(2026, 11, 1, 8, 0);
    expect((await logbook.createBackup()).fileName).toBe('drone-logbook-2026-12-01.txt');
  });

  it('resets Last backup only when marked', async () => {
    const logbook = await fresh();
    await logbook.createBackup();
    expect((await logbook.backupStatus()).lastBackupAt).toBeUndefined();
    await logbook.markBackedUp();
    expect(await logbook.backupStatus()).toEqual({ lastBackupAt: now.toISOString(), storage: 'protected' });
  });
});

describe('refusals change nothing', () => {
  const refuse = async (text: string, reason: BackupError['reason']) => {
    const logbook = await fresh();
    await seed();
    const before = await dump();
    const error = await logbook.restoreBackup(text).then(() => null, (e: unknown) => e);
    expect(error).toBeInstanceOf(BackupError);
    expect((error as BackupError).reason).toBe(reason);
    expect(await dump()).toEqual(before);
  };

  it('non-JSON, other JSON and no marker', async () => {
    await refuse('not json {', 'not-a-backup');
    await refuse('{"a":1}', 'not-a-backup');
    await refuse('[1,2]', 'not-a-backup');
  });
  it('a newer format', () => refuse(goodFile({ formatVersion: BACKUP_FORMAT + 1 }), 'newer-format'));
  it('a bad format version, save time or tables', async () => {
    await refuse(goodFile({ formatVersion: 'x' }), 'corrupt');
    await refuse(goodFile({ savedAt: 'yesterday' }), 'corrupt');
    await refuse(goodFile({ tables: { flights: [] } }), 'corrupt');
    await refuse(goodFile({ tables: { ...emptyTables(), flights: [3] } }), 'corrupt');
  });
  it('rolls back when a row fails to write halfway through', async () => {
    const logbook = await fresh();
    await seed();
    const before = await dump();
    const tables = { ...emptyTables(), aircraft: [{ id: 1 }, { id: 1 }] }; // duplicate key
    await expect(logbook.restoreBackup(goodFile({ tables }))).rejects.toThrow();
    expect(await dump()).toEqual(before);
  });
  it('a restore while a flight runs', async () => {
    const logbook = await fresh();
    await seed(RUNNING);
    const before = await dump();
    await expect(logbook.restoreBackup(goodFile())).rejects.toMatchObject({ reason: 'flight-running' });
    expect(await dump()).toEqual(before);
  });
});

describe('Stop missed flights', () => {
  it('do not count as running, so restore still works after a stale close', async () => {
    const logbook = await fresh();
    await seed({ ...RUNNING, flights: { ...RUNNING.flights, stopMissed: true } });
    expect(await logbook.flightRunning()).toBe(false);
    await expect(logbook.restoreBackup(goodFile())).resolves.not.toThrow();
  });
});

describe('upgrade chain', () => {
  const doc = (v: number): BackupDocument => ({ format: BACKUP_MARKER, formatVersion: v, appVersion: '1', savedAt: '2026-11-01T00:00:00.000Z', tables: {} });

  it('runs each step in order up to the current format', () => {
    const seen: number[] = [];
    const step = (k: number) => (d: BackupDocument) => {
      seen.push(k);
      return { ...d, tables: { ...d.tables, [`from${k}`]: [] } };
    };
    const out = upgradeBackup(doc(1), { 1: step(1), 2: step(2) }, 3);
    expect(seen).toEqual([1, 2]);
    expect(out.formatVersion).toBe(3);
    expect(Object.keys(out.tables)).toEqual(['from1', 'from2']);
  });
  it('leaves a current document alone and refuses a gap', () => {
    expect(upgradeBackup(doc(2), {}, 2)).toEqual(doc(2));
    expect(() => upgradeBackup(doc(1), {}, 2)).toThrow(BackupError);
  });
  it('accepts a current-format file through parseBackup', () => {
    expect(parseBackup(goodFile()).formatVersion).toBe(BACKUP_FORMAT);
  });
});

describe('restore preview', () => {
  it('compares the file with the device and warns when the device is newer', async () => {
    const logbook = await fresh();
    await seed();
    const file = await logbook.createBackup();
    let preview = await logbook.previewRestore(file.text);
    expect(preview.deviceIsNewer).toBe(false);
    expect(preview.file).toMatchObject({ flights: 1, appVersion: '9.9.9', newestFlightAt: '2026-11-20T10:00:00.000Z' });
    const db = new LogbookDb(currentName);
    await db.flights.add({ ...BACKUP_FIXTURES.flights, id: 2, startedAt: '2026-11-25T10:00:00.000Z' } as never);
    db.close();
    preview = await logbook.previewRestore(file.text);
    expect(preview.deviceIsNewer).toBe(true);
    expect(preview.device.flights).toBe(2);
  });
});

describe('hasData', () => {
  it('is false until anything is recorded', async () => {
    const logbook = await fresh();
    expect(await logbook.hasData()).toBe(false);
    await logbook.updateSettings({ theme: 'night' });
    expect(await logbook.hasData()).toBe(false);
    await logbook.addAircraft({ name: 'A', kind: 'fpv', note: '' });
    expect(await logbook.hasData()).toBe(true);
  });
});

describe('backup nudge', () => {
  const flightAt = async (iso: string) => {
    const db = new LogbookDb(currentName);
    const { id: _id, ...rest } = BACKUP_FIXTURES.flights;
    await db.flights.add({ ...rest, startedAt: iso } as never);
    db.close();
  };
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

  it('stays quiet with no flights', async () => {
    const logbook = await fresh();
    expect(await logbook.backupNudge()).toBe(false);
  });
  it('nudges at 7 days when protected', async () => {
    const logbook = await fresh('protected');
    await logbook.markBackedUp();
    now = new Date(now.getTime() + 5 * 86_400_000);
    await flightAt(now.toISOString());
    expect(await logbook.backupNudge()).toBe(false);
    now = new Date(now.getTime() + 3 * 86_400_000);
    expect(await logbook.backupNudge()).toBe(true);
  });
  it('nudges at 3 days when not protected', async () => {
    const logbook = await fresh('not-protected');
    await logbook.markBackedUp();
    now = new Date(now.getTime() + 2 * 86_400_000);
    await flightAt(now.toISOString());
    expect(await logbook.backupNudge()).toBe(false);
    now = new Date(now.getTime() + 1 * 86_400_000);
    expect(await logbook.backupNudge()).toBe(true);
  });
  it('stays quiet when every flight is older than the backup', async () => {
    const logbook = await fresh();
    await flightAt(daysAgo(30));
    await logbook.markBackedUp();
    now = new Date(now.getTime() + 20 * 86_400_000);
    expect(await logbook.backupNudge()).toBe(false);
  });
  it('with no backup ever, counts from the oldest flight', async () => {
    const logbook = await fresh();
    await flightAt(daysAgo(2));
    expect(await logbook.backupNudge()).toBe(false);
    await flightAt(daysAgo(9));
    expect(await logbook.backupNudge()).toBe(true);
  });
});
