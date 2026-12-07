import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LogbookDb } from './db';
import { memoryLocks, memoryRemoteCopy, openLogbook, type Locks, type Logbook, type RemoteCopy, type SyncResult } from './index';

let now = new Date(2026, 11, 7, 9, 0);
const clock = { now: () => now };
const later = (minutes = 1) => {
  now = new Date(now.getTime() + minutes * 60_000);
};
let opened: Logbook[] = [];
let tabs: Logbook[] = [];
let names = new Map<Logbook, string>();
let n = 0;
let remote: RemoteCopy;

async function device(): Promise<Logbook> {
  const name = `test-sync-${++n}`;
  const logbook = await openLogbook({ name, clock, storage: null, appVersion: '9.9.9' });
  opened.push(logbook);
  names.set(logbook, name);
  return logbook;
}

beforeEach(() => {
  now = new Date(2026, 11, 7, 9, 0);
  remote = memoryRemoteCopy();
});

afterEach(async () => {
  tabs.forEach((l) => l.close());
  tabs = [];
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
  names = new Map();
});

const phoneSync = (l: Logbook) => l.syncNow(remote, { device: 'phone' });
const computerSync = (l: Logbook) => l.syncNow(remote, { device: 'computer' });
const addAircraft = (l: Logbook, name: string, note = '') => l.addAircraft({ name, kind: 'fpv', note });

/** What a device holds, as its backup file would say. */
async function holds(l: Logbook): Promise<Record<string, Record<string, unknown>[]>> {
  return JSON.parse((await l.createBackup()).text).tables;
}
const aircraftNames = async (l: Logbook) => (await holds(l)).aircraft.map((a) => a.name);

describe('first sync', () => {
  it('sends when there is no synced copy, and an empty device applies it with no questions', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    expect(await phoneSync(phone)).toEqual({ outcome: 'sent' });

    const computer = await device();
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
    expect(await holds(computer)).toEqual(await holds(phone));
  });

  it('sends nothing from an empty device, so the next device with data becomes the synced copy', async () => {
    const computer = await device();
    await computer.updateSettings({ theme: 'night' });
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
    expect(await remote.read()).toBeNull();

    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    expect(await phoneSync(phone)).toEqual({ outcome: 'sent' });
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
  });

  it('writes the synced copy as a gzipped backup document with its revision, time and device kind', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await phone.updateSettings({ theme: 'night' });
    await phone.markBackedUp();
    await phoneSync(phone);

    const copy = (await remote.read())!;
    expect(copy).toMatchObject({ revision: 1, writtenAt: now.toISOString(), device: 'phone' });
    expect([...copy.content.slice(0, 2)]).toEqual([0x1f, 0x8b]); // gzip's magic bytes
    const text = await new Response(new Response(copy.content.slice()).body!.pipeThrough(new DecompressionStream('gzip'))).text();
    const doc = JSON.parse(text);
    expect(doc).toMatchObject({ format: 'drone-logbook-backup', formatVersion: 1, appVersion: '9.9.9' });
    expect(doc.tables.aircraft).toHaveLength(1);
    expect(doc.tables.settings).toEqual([]);
  });
});

/** Two devices in step on one aircraft, a minute ago. */
async function paired() {
  const phone = await device();
  await addAircraft(phone, 'Nazgul');
  await phoneSync(phone);
  const computer = await device();
  await computerSync(computer);
  later();
  return { phone, computer };
}

/** Runs a sync that must ask, and returns the question. */
async function question(sync: Promise<SyncResult>) {
  const result = await sync;
  if (result.outcome !== 'conflict' && result.outcome !== 'confirm-replace') throw new Error(`no question: ${result.outcome}`);
  return result;
}

describe('a never-synced device with data meeting a synced copy', () => {
  async function meeting() {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await phoneSync(phone);
    const computer = await device();
    await addAircraft(computer, 'Mavic');
    await addAircraft(computer, 'Avata');
    return { phone, computer, writtenAt: now.toISOString() };
  }

  it('reports both sides and changes nothing until told', async () => {
    const { computer, writtenAt } = await meeting();
    const before = await holds(computer);
    const expected = {
      outcome: 'confirm-replace',
      revision: 1,
      synced: { flights: 0, aircraft: 1, gear: 0, packs: 0, spots: 0, writtenAt, device: 'phone' },
      device: { flights: 0, aircraft: 2, gear: 0, packs: 0, spots: 0 },
    };
    expect(await computerSync(computer)).toEqual(expected);
    expect(await computerSync(computer)).toEqual(expected);
    expect(await holds(computer)).toEqual(before);
    expect(await computer.syncStatus()).toEqual({});
    expect((await remote.read())!.revision).toBe(1);
  });

  it('replaces the device once told', async () => {
    const { computer } = await meeting();
    const { revision } = await question(computerSync(computer));
    const result = await computer.syncNow(remote, { device: 'computer', choice: { keep: 'synced', revision } });
    expect(result).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
  });

  it('never sends over the synced copy on a first sync, even when asked to keep the device', async () => {
    const { computer } = await meeting();
    const result = await computer.syncNow(remote, { device: 'computer', choice: { keep: 'device', revision: 1 } });
    expect(result.outcome).toBe('confirm-replace');
    expect((await remote.read())!.revision).toBe(1);
  });

  it('counts papers alone as data', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await phoneSync(phone);
    const computer = await device();
    await computer.savePapers({ trustPassed: true });
    expect((await computerSync(computer)).outcome).toBe('confirm-replace');
  });

  it('is simply in step when it already holds the same logbook', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await phoneSync(phone);
    const computer = await device();
    await computer.restoreBackup((await phone.createBackup()).text);
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
    expect(await computer.syncStatus()).toEqual({ lastSyncAt: now.toISOString() });
  });
});

describe('both sides changed', () => {
  async function diverged() {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    const writtenAt = now.toISOString();
    await addAircraft(computer, 'Avata');
    return { phone, computer, writtenAt };
  }

  it('reports both sides and changes nothing until told which to keep', async () => {
    const { computer, writtenAt } = await diverged();
    const before = await holds(computer);
    expect(await computerSync(computer)).toEqual({
      outcome: 'conflict',
      revision: 2,
      synced: { flights: 0, aircraft: 2, gear: 0, packs: 0, spots: 0, writtenAt, device: 'phone' },
      device: { flights: 0, aircraft: 2, gear: 0, packs: 0, spots: 0 },
    });
    expect(await holds(computer)).toEqual(before);
    expect((await remote.read())!.revision).toBe(2);
  });

  it('keeping this device sends it, and the other device applies it', async () => {
    const { phone, computer } = await diverged();
    const { revision } = await question(computerSync(computer));
    expect(await computer.syncNow(remote, { device: 'computer', choice: { keep: 'device', revision } })).toEqual({ outcome: 'sent' });
    expect(await phoneSync(phone)).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(phone)).toEqual(['Nazgul', 'Avata']);
  });

  it('keeping the synced copy applies it', async () => {
    const { computer } = await diverged();
    const { revision } = await question(computerSync(computer));
    expect(await computer.syncNow(remote, { device: 'computer', choice: { keep: 'synced', revision } })).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Mavic']);
  });

  it('asks again when the synced copy moved after the pilot saw it', async () => {
    const { phone, computer } = await diverged();
    const { revision } = await question(computerSync(computer));
    await addAircraft(phone, 'Tinywhoop');
    await phoneSync(phone);
    const result = await computer.syncNow(remote, { device: 'computer', choice: { keep: 'device', revision } });
    expect(result).toMatchObject({ outcome: 'conflict', revision: 3 });
    expect((await remote.read())!.revision).toBe(3);
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Avata']);
  });
});

describe('safety copies', () => {
  /** The aircraft each safety copy holds. */
  async function kept(l: Logbook) {
    const names = (text?: string) => text && JSON.parse(text).tables.aircraft.map((a: { name: string }) => a.name);
    const { chosen, routine } = await l.safetyCopies();
    return { ...(chosen && { chosen: names(chosen.text) }), ...(routine && { routine: names(routine.text) }) };
  }
  const phoneAdds = async (phone: Logbook, name: string) => {
    await addAircraft(phone, name);
    await phoneSync(phone);
  };

  /** The computer's two aircraft have just been replaced by the phone's one. */
  async function replaced() {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await phoneSync(phone);
    const computer = await device();
    await addAircraft(computer, 'Mavic');
    await addAircraft(computer, 'Avata');
    const before = await holds(computer);
    later();
    await computer.syncNow(remote, { device: 'computer', choice: { keep: 'synced', revision: 1 } });
    return { phone, computer, before };
  }

  it('keeps what the pilot discarded by choosing, readable as a backup file', async () => {
    const { computer, before } = await replaced();
    expect(await kept(computer)).toEqual({ chosen: ['Mavic', 'Avata'] });
    const copy = (await computer.safetyCopies()).chosen!;
    expect(copy.fileName).toBe('drone-logbook-discarded-copy-2026-12-07-0901.txt');
    expect(copy.savedAt).toBe(now.toISOString());
    expect(JSON.parse(copy.text).tables).toEqual(before);
    expect((await computer.previewRestore(copy.text)).file).toMatchObject({ aircraft: 2 });
    const other = await device();
    await other.restoreBackup(copy.text);
    expect(await holds(other)).toEqual(before);
  });

  it('keeps what a routine update replaced apart, so updates never push out what was chosen away', async () => {
    const { phone, computer } = await replaced();
    await phoneAdds(phone, 'Tinywhoop');
    await computerSync(computer);
    expect(await kept(computer)).toEqual({ chosen: ['Mavic', 'Avata'], routine: ['Nazgul'] });
    expect((await computer.safetyCopies()).routine!.fileName).toBe('drone-logbook-safety-copy-2026-12-07-0901.txt');
    await phoneAdds(phone, 'Cinewhoop');
    await computerSync(computer);
    expect(await kept(computer)).toEqual({ chosen: ['Mavic', 'Avata'], routine: ['Nazgul', 'Tinywhoop'] });
  });

  it('overwrites what was chosen away only with another choice', async () => {
    const { phone, computer } = await replaced();
    await phoneAdds(phone, 'Tinywhoop');
    await addAircraft(computer, 'Vista');
    const { revision } = await question(computerSync(computer));
    await computer.syncNow(remote, { device: 'computer', choice: { keep: 'synced', revision } });
    expect(await kept(computer)).toEqual({ chosen: ['Nazgul', 'Vista'] });
  });

  it('brings back what was chosen away, keeping it and what it replaced, and then sends', async () => {
    const { phone, computer, before } = await replaced();
    await computer.updateSettings({ theme: 'night' });
    await computer.restoreSafetyCopy('chosen');
    expect((await holds(computer)).aircraft).toEqual(before.aircraft);
    expect((await computer.readSettings()).theme).toBe('night');
    expect((await computer.backupStatus()).lastBackupAt).toBeUndefined();
    expect(await kept(computer)).toEqual({ chosen: ['Mavic', 'Avata'], routine: ['Nazgul'] });
    expect(await computerSync(computer)).toEqual({ outcome: 'sent' });
    expect(await phoneSync(phone)).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(phone)).toEqual(['Mavic', 'Avata']);
  });

  it('brings back what an update replaced without touching what was chosen away', async () => {
    const { phone, computer } = await replaced();
    await phoneAdds(phone, 'Tinywhoop');
    await computerSync(computer);
    await computer.restoreSafetyCopy('routine');
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
    expect(await kept(computer)).toEqual({ chosen: ['Mavic', 'Avata'], routine: ['Nazgul', 'Tinywhoop'] });
  });

  it('is not made when there was nothing to replace', async () => {
    const { phone, computer } = await paired();
    expect(await phone.safetyCopies()).toEqual({});
    expect(await computer.safetyCopies()).toEqual({});
    await expect(computer.restoreSafetyCopy('routine')).rejects.toThrow('There is no safety copy');
    await expect(computer.restoreSafetyCopy('chosen')).rejects.toThrow('There is no safety copy');
  });

  it('survives a restore and never goes into a backup file, nor does the sync state', async () => {
    const { phone, computer } = await replaced();
    await phoneAdds(phone, 'Tinywhoop');
    await computerSync(computer);
    const file = await computer.createBackup();
    expect(JSON.parse(file.text).tables.settings).toEqual([]);
    const synced = await computer.syncStatus();
    later();
    await computer.restoreBackup(file.text);
    expect(await kept(computer)).toEqual({ chosen: ['Mavic', 'Avata'], routine: ['Nazgul'] });
    expect(await computer.syncStatus()).toEqual(synced);
  });
});

describe('device-only facts', () => {
  it('keeps the theme and last backup date of each device when applying', async () => {
    const { phone, computer } = await paired();
    await computer.updateSettings({ theme: 'night' });
    await computer.markBackedUp();
    const backedUp = now.toISOString();
    later();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
    expect((await computer.readSettings()).theme).toBe('night');
    expect((await computer.backupStatus()).lastBackupAt).toBe(backedUp);
    expect((await phone.readSettings()).theme).toBe('day');
    expect((await phone.backupStatus()).lastBackupAt).toBeUndefined();
  });

  it('does not count a theme change or a backup as a change to send', async () => {
    const { phone } = await paired();
    await phone.updateSettings({ theme: 'night' });
    await phone.markBackedUp();
    expect(await phoneSync(phone)).toEqual({ outcome: 'nothing' });
  });
});

async function startFlight(l: Logbook) {
  const db = new LogbookDb(names.get(l)!);
  await db.flights.add({ aircraftId: 1, packId: 1, sessionId: 1, startedAt: now.toISOString(), crash: false, note: '', startedOn: 'charged' } as never);
  db.close();
}

/** The synced copy as a device running other code might have written it. */
async function writeCopy(text: string | Uint8Array) {
  const content =
    typeof text === 'string' ? new Uint8Array(await new Response(new Response(text).body!.pipeThrough(new CompressionStream('gzip'))).arrayBuffer()) : text;
  const revision = (await remote.read())?.revision ?? null;
  await remote.write({ revision: (revision ?? 0) + 1, writtenAt: now.toISOString(), device: 'computer', writer: 'elsewhere', content }, revision);
}

const doc = async (l: Logbook, patch: (d: { formatVersion: number; tables: Record<string, unknown[]> }) => void) => {
  const parsed = JSON.parse((await l.createBackup()).text);
  patch(parsed);
  return JSON.stringify(parsed);
};

describe('refusals leave both sides as they were', () => {
  async function untouched(l: Logbook, expected: SyncResult) {
    const held = await holds(l);
    const status = await l.syncStatus();
    const copy = await remote.read();
    expect(await computerSync(l)).toEqual(expected);
    expect(await holds(l)).toEqual(held);
    expect(await l.syncStatus()).toEqual(status);
    expect(await remote.read()).toEqual(copy);
  }

  it('sends nothing while a flight runs', async () => {
    const { computer } = await paired();
    await startFlight(computer);
    await untouched(computer, { outcome: 'flight-running' });
  });

  it('applies nothing while a flight runs', async () => {
    const { phone, computer } = await paired();
    await startFlight(computer);
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    await untouched(computer, { outcome: 'flight-running' });
  });

  it('refuses a synced copy in a newer format, even with changes to send', async () => {
    const { computer } = await paired();
    await writeCopy(await doc(computer, (d) => (d.formatVersion = 2)));
    await untouched(computer, { outcome: 'refused', reason: 'newer-format' });
    await addAircraft(computer, 'Mavic');
    await untouched(computer, { outcome: 'refused', reason: 'newer-format' });
  });

  it('treats a table this app does not know as a newer format, so it is never dropped', async () => {
    const { computer } = await paired();
    await writeCopy(await doc(computer, (d) => (d.tables.propellers = [{ id: 1 }])));
    await untouched(computer, { outcome: 'refused', reason: 'newer-format' });
  });

  it('treats a copy from a newer database version as a newer format, whatever its tables', async () => {
    const { computer } = await paired();
    const newer = computer.schemaVersion + 1;
    // new fields on rows this app knows: nothing else about the file gives it away
    await writeCopy(
      await doc(computer, (d) => {
        Object.assign(d, { schemaVersion: newer });
        Object.assign(d.tables.aircraft[0] as object, { props: 'tri-blade' });
      }),
    );
    await untouched(computer, { outcome: 'refused', reason: 'newer-format' });
    await writeCopy(await doc(computer, (d) => Object.assign(d, { schemaVersion: newer, tables: {} })));
    await untouched(computer, { outcome: 'refused', reason: 'newer-format' });
  });

  it('says which database version wrote the synced copy', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await phoneSync(phone);
    const { content } = (await remote.read())!;
    const text = await new Response(new Response(content.slice()).body!.pipeThrough(new DecompressionStream('gzip'))).text();
    expect(JSON.parse(text).schemaVersion).toBe(phone.schemaVersion);
  });

  it('refuses a synced copy it cannot read', async () => {
    const { computer } = await paired();
    await writeCopy(new Uint8Array([1, 2, 3]));
    await untouched(computer, { outcome: 'refused', reason: 'corrupt' });
    await writeCopy('{"hello":1}');
    await untouched(computer, { outcome: 'refused', reason: 'corrupt' });
  });

  it('refuses to send more than 900 KB compressed', async () => {
    const { computer } = await paired();
    // Random text barely compresses: about 1.1 MB of it stays well over the limit.
    let note = '';
    for (let i = 0; i < 25; i++) note += btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(45_000))));
    await addAircraft(computer, 'Big', note);
    await untouched(computer, { outcome: 'refused', reason: 'too-large' });
    expect((await computer.createBackup()).text).toContain(note);
  });
});

describe('whether sync is turned on', () => {
  it('is off until turned on, and stays so across a reload', async () => {
    const phone = await device();
    expect(await phone.syncEnabled()).toBe(false);
    await phone.setSyncEnabled(true);

    const reopened = await openLogbook({ name: names.get(phone)!, clock, storage: null });
    expect(await reopened.syncEnabled()).toBe(true);
    await reopened.setSyncEnabled(false);
    expect(await phone.syncEnabled()).toBe(false);
    reopened.close();
  });

  it('is this device only: not in a backup or the synced copy, and a restore or a sync leaves it', async () => {
    const { phone, computer } = await paired();
    await computer.setSyncEnabled(true);
    const file = await computer.createBackup();
    expect(JSON.parse(file.text).tables.settings).toEqual([]);
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
    await computer.restoreBackup(file.text);
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
    expect(await computer.syncEnabled()).toBe(true);
    expect(await phone.syncEnabled()).toBe(false);
  });
});

describe('safety copy while a flight runs', () => {
  it('is not brought back', async () => {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    await computerSync(computer);
    await startFlight(computer);
    const held = await holds(computer);
    await expect(computer.restoreSafetyCopy('routine')).rejects.toMatchObject({ reason: 'flight-running' });
    expect(await holds(computer)).toEqual(held);
  });
});

describe('things moving while a sync is under way', () => {
  /** The shared remote copy, running `meanwhile` once just before the named call goes through. */
  function interrupted(call: 'read' | 'write', meanwhile: () => Promise<unknown>): RemoteCopy {
    let pending: (() => Promise<unknown>) | undefined = meanwhile;
    const shared = remote;
    const interrupt = async (name: string) => {
      if (name !== call || !pending) return;
      const run = pending;
      pending = undefined;
      await run();
    };
    return {
      read: async () => (await interrupt('read'), shared.read()),
      write: async (copy, expected) => (await interrupt('write'), shared.write(copy, expected)),
    };
  }

  it('asks, rather than forcing, when the revision moved before its write', async () => {
    const { phone, computer } = await paired();
    await addAircraft(computer, 'Avata');
    await addAircraft(phone, 'Mavic');
    const result = await computer.syncNow(interrupted('write', () => phoneSync(phone)), { device: 'computer' });
    expect(result).toMatchObject({ outcome: 'conflict', revision: 2 });
    expect((await remote.read())!.device).toBe('phone');
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Avata']);
  });

  it('asks when another device made the first synced copy in the meantime', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    const computer = await device();
    await addAircraft(computer, 'Mavic');
    const result = await computer.syncNow(interrupted('write', () => phoneSync(phone)), { device: 'computer' });
    expect(result.outcome).toBe('confirm-replace');
    expect((await remote.read())!.device).toBe('phone');
  });

  it('gives up, remembering nothing, if the write keeps being rejected', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    const rejecting: RemoteCopy = { read: async () => null, write: async () => false };
    await expect(phone.syncNow(rejecting, { device: 'phone' })).rejects.toThrow('The synced copy kept changing');
    expect(await phone.syncStatus()).toEqual({});
  });

  it('does not apply over a change made on this device in the meantime', async () => {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    const result = await computer.syncNow(interrupted('read', () => addAircraft(computer, 'Avata')), { device: 'computer' });
    expect(result.outcome).toBe('conflict');
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Avata']);
  });

  it('does not send once a flight has started in the meantime', async () => {
    const { computer } = await paired();
    await addAircraft(computer, 'Avata');
    const result = await computer.syncNow(interrupted('read', () => startFlight(computer)), { device: 'computer' });
    expect(result).toEqual({ outcome: 'flight-running' });
    expect((await remote.read())!.revision).toBe(1);
  });

  it('does not apply once a flight has started in the meantime', async () => {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    const result = await computer.syncNow(interrupted('read', () => startFlight(computer)), { device: 'computer' });
    expect(result).toEqual({ outcome: 'flight-running' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
  });

  it('holds an apply the app is not ready for, changing nothing, and applies it when asked again', async () => {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    const before = await computer.syncStatus();
    later();
    expect(await computer.syncNow(remote, { device: 'computer', mayApply: () => false })).toEqual({ outcome: 'held' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
    expect(await computer.safetyCopies()).toEqual({});
    expect(await computer.syncStatus()).toEqual(before);
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Mavic']);
  });

  it('asks whether it may apply only once the incoming data is about to land', async () => {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    let ready = true;
    const opening: RemoteCopy = { read: async () => ((ready = false), remote.read()), write: remote.write };
    expect(await computer.syncNow(opening, { device: 'computer', mayApply: () => ready })).toEqual({ outcome: 'held' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
  });

  it('still sends while it may not apply', async () => {
    const { computer } = await paired();
    await addAircraft(computer, 'Mavic');
    expect(await computer.syncNow(remote, { device: 'computer', mayApply: () => false })).toEqual({ outcome: 'sent' });
  });

  it('remembers nothing when the remote copy cannot be reached', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    const offline: RemoteCopy = { read: async () => null, write: async () => Promise.reject(new Error('offline')) };
    await expect(phone.syncNow(offline, { device: 'phone' })).rejects.toThrow('offline');
    expect(await phone.syncStatus()).toEqual({});
  });
});

describe('a write whose reply never arrived', () => {
  /** Stores what it is given, then fails as a dropped connection (or a killed app) would. */
  const lossy = (): RemoteCopy => ({
    read: () => remote.read(),
    write: async (copy, expected) => {
      await remote.write(copy, expected);
      throw new Error('reply lost');
    },
  });

  it('is not mistaken for another device when this one then changes again', async () => {
    const { phone, computer } = await paired();
    await addAircraft(computer, 'Mavic');
    await expect(computer.syncNow(lossy(), { device: 'computer' })).rejects.toThrow('reply lost');
    await addAircraft(computer, 'Avata');
    expect(await computerSync(computer)).toEqual({ outcome: 'sent' });
    expect(await phoneSync(phone)).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(phone)).toEqual(['Nazgul', 'Mavic', 'Avata']);
  });

  it('is not mistaken for another device on the very first send', async () => {
    const phone = await device();
    await addAircraft(phone, 'Nazgul');
    await expect(phone.syncNow(lossy(), { device: 'phone' })).rejects.toThrow('reply lost');
    await addAircraft(phone, 'Mavic');
    expect(await phoneSync(phone)).toEqual({ outcome: 'sent' });
  });

  it('is in step, and recorded, when nothing changed since', async () => {
    const { computer } = await paired();
    await addAircraft(computer, 'Mavic');
    await expect(computer.syncNow(lossy(), { device: 'computer' })).rejects.toThrow('reply lost');
    later();
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
    expect(await computer.syncStatus()).toEqual({ lastSyncAt: now.toISOString() });
  });

  it("is not undone by this device's older state when the change was taken back", async () => {
    const { computer } = await paired();
    const id = await addAircraft(computer, 'Mavic');
    await expect(computer.syncNow(lossy(), { device: 'computer' })).rejects.toThrow('reply lost');
    await computer.deleteAircraft(id);
    expect(await computerSync(computer)).toEqual({ outcome: 'sent' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
  });
});

/** Another tab on the same device: a second logbook over the same database. */
async function tab(of: Logbook, options: { locks?: Locks } = {}): Promise<Logbook> {
  const logbook = await openLogbook({ name: names.get(of)!, clock, storage: null, appVersion: '9.9.9', ...options });
  tabs.push(logbook);
  return logbook;
}

/** A remote copy whose next read waits until `go()`; `reading` resolves once it is waiting. */
function paused() {
  let go!: () => void;
  let arrived!: () => void;
  const gate = new Promise<void>((resolve) => (go = resolve));
  const reading = new Promise<void>((resolve) => (arrived = resolve));
  let reads = 0;
  const waiting: RemoteCopy = {
    async read() {
      reads++;
      if (reads === 1) {
        arrived();
        await gate;
      }
      return remote.read();
    },
    write: (copy, expected) => remote.write(copy, expected),
  };
  return { remote: waiting, reading, go, reads: () => reads };
}

describe('two tabs on one device', () => {
  const syncedNames = async () => {
    const other = await device();
    await computerSync(other);
    return aircraftNames(other);
  };

  it('never sends what one tab read before the other tab applied a newer copy', async () => {
    const { phone, computer } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    // locks of its own, as in a browser that cannot serialise tabs
    const other = await tab(computer, { locks: memoryLocks() });
    // the first tab stops while hashing what it has just read, which is when the other one gets in
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    let go!: () => void;
    let arrived!: () => void;
    const gate = new Promise<void>((resolve) => (go = resolve));
    const hashing = new Promise<void>((resolve) => (arrived = resolve));
    vi.spyOn(crypto.subtle, 'digest').mockImplementationOnce(async (algorithm, data) => {
      arrived();
      await gate;
      return digest(algorithm, data);
    });
    const first = computerSync(computer);
    await hashing;
    expect(await computerSync(other)).toEqual({ outcome: 'applied' });
    go();
    expect(await first).toEqual({ outcome: 'nothing' });
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Mavic']);
    expect(await syncedNames()).toEqual(['Nazgul', 'Mavic']);
  });

  /** The phone is a step ahead of the computer, which has a second tab open. */
  async function behindWithTwoTabs() {
    const { phone, computer } = await paired();
    const other = await tab(computer);
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    return { phone, computer, other };
  }

  it('does not apply while the other tab holds something unsaved, and says when it lets go', async () => {
    const { computer, other } = await behindWithTwoTabs();
    const release = other.holdIncoming();
    expect(await computerSync(computer)).toEqual({ outcome: 'held', elsewhere: true });
    expect(await aircraftNames(computer)).toEqual(['Nazgul']);
    let free = false;
    const waited = computer.otherTabsLetGo().then(() => (free = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(free).toBe(false);
    release();
    await waited;
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
  });

  it("keeps the pilot's answer waiting too while the other tab holds", async () => {
    const { computer, other } = await behindWithTwoTabs();
    await addAircraft(computer, 'Avata');
    const question = await computerSync(computer);
    if (question.outcome !== 'conflict') throw new Error(`got ${question.outcome}`);
    const release = other.holdIncoming();
    const choice = { keep: 'synced', revision: question.revision } as const;
    expect(await computer.syncNow(remote, { device: 'computer', choice })).toEqual({ outcome: 'held', elsewhere: true });
    expect(await aircraftNames(computer)).toEqual(['Nazgul', 'Avata']);
    release();
  });

  it("leaves a tab's own hold to the caller", async () => {
    const { computer } = await behindWithTwoTabs();
    const release = computer.holdIncoming();
    expect(await computerSync(computer)).toEqual({ outcome: 'applied' });
    release();
  });

  it('syncs one tab at a time', async () => {
    const { computer } = await paired();
    const other = await tab(computer);
    const slow = paused();
    const first = computer.syncNow(slow.remote, { device: 'computer' });
    await slow.reading;
    let done = false;
    const second = other.syncNow(slow.remote, { device: 'computer' }).then((result) => ((done = true), result));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(done).toBe(false);
    expect(slow.reads()).toBe(1);
    slow.go();
    expect(await first).toEqual({ outcome: 'nothing' });
    expect(await second).toEqual({ outcome: 'nothing' });
  });
});

describe('the change table', () => {

  it('does nothing when neither side changed', async () => {
    const { phone, computer } = await paired();
    expect(await phoneSync(phone)).toEqual({ outcome: 'nothing' });
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
    expect((await remote.read())!.revision).toBe(1);
  });

  it('sends a change made here, and the other device applies it', async () => {
    const { phone, computer } = await paired();
    await addAircraft(computer, 'Mavic');
    expect(await computerSync(computer)).toEqual({ outcome: 'sent' });
    expect(await phoneSync(phone)).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(phone)).toEqual(['Nazgul', 'Mavic']);
    expect(await phoneSync(phone)).toEqual({ outcome: 'nothing' });
    expect(await computerSync(computer)).toEqual({ outcome: 'nothing' });
  });

  it('records the time of the last send or apply', async () => {
    const { phone, computer } = await paired();
    expect(await phone.syncStatus()).toEqual({ lastSyncAt: new Date(2026, 11, 7, 9, 0).toISOString() });
    await addAircraft(phone, 'Mavic');
    await phoneSync(phone);
    expect(await phone.syncStatus()).toEqual({ lastSyncAt: now.toISOString() });
    later();
    await computerSync(computer);
    expect(await computer.syncStatus()).toEqual({ lastSyncAt: now.toISOString() });
  });
});

describe('what the app changes by itself', () => {
  /** Both devices in step with a session left open; the computer then changes the synced copy. */
  async function forgotten({ flying = false } = {}) {
    const phone = await device();
    const aircraftId = await addAircraft(phone, 'Nazgul');
    const [packId] = await phone.addPacks({ count: 1, fits: [aircraftId] });
    await phone.startSession({ spotId: await phone.addSpot({ name: 'Park' }) });
    await phoneSync(phone);
    const computer = await device();
    await computerSync(computer);
    if (flying) await phone.startFlight({ aircraftId, packId });
    later();
    await addAircraft(computer, 'Mavic');
    await computerSync(computer);
    later(4 * 60); // long past stale
    return { phone, computer };
  }

  it('does not turn a newer synced copy into a conflict when it closed a stale session', async () => {
    const { phone } = await forgotten();
    expect(await phone.closeStale()).toBeDefined();
    expect(await phoneSync(phone)).toEqual({ outcome: 'applied' });
    expect(await aircraftNames(phone)).toEqual(['Nazgul', 'Mavic']);
  });

  it('is still sent when the synced copy has not moved', async () => {
    const phone = await device();
    await phone.startSession({ spotId: await phone.addSpot({ name: 'Park' }) });
    await phoneSync(phone);
    later(4 * 60);
    await phone.closeStale();
    expect(await phoneSync(phone)).toEqual({ outcome: 'sent' });
  });

  it('does not hide what the pilot changed before it', async () => {
    const { phone } = await forgotten();
    await addAircraft(phone, 'Avata');
    await phone.closeStale();
    expect((await phoneSync(phone)).outcome).toBe('conflict');
  });

  it('does not hide what the pilot changed after it', async () => {
    const { phone } = await forgotten();
    await phone.closeStale();
    await addAircraft(phone, 'Avata');
    expect((await phoneSync(phone)).outcome).toBe('conflict');
  });

  it('does not hide an unsent flight that was left running', async () => {
    const { phone } = await forgotten({ flying: true });
    await phone.closeStale();
    expect((await phoneSync(phone)).outcome).toBe('conflict');
  });

  it('does not raise a conflict when it happens while a sync is under way', async () => {
    const { phone } = await forgotten();
    const slow: RemoteCopy = { read: async () => (await phone.closeStale(), remote.read()), write: remote.write };
    expect(await phone.syncNow(slow, { device: 'phone' })).toEqual({ outcome: 'applied' });
  });

  it('leaves no trace in a backup file', async () => {
    const { phone } = await forgotten();
    await phone.closeStale();
    expect((await holds(phone)).settings).toEqual([]);
  });
});
