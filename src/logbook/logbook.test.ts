import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

const fixedClock = { now: () => new Date('2026-11-30T09:00:00Z') };
let opened: Logbook[] = [];
let dbCount = 0;

/** A fresh, empty logbook in its own database for every test. */
async function fresh(storage?: Parameters<typeof openLogbook>[0]['storage']): Promise<Logbook> {
  const logbook = await openLogbook({
    name: `test-logbook-${++dbCount}`,
    clock: fixedClock,
    storage,
  });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

describe('logbook data module', () => {
  it('opens at the latest schema version', async () => {
    const logbook = await fresh();
    expect(logbook.schemaVersion).toBe(6);
  });

  it('upgrades a version 1 database, keeping its settings and adding empty aircraft and gear', async () => {
    const name = 'test-logbook-v1-upgrade';
    const v1 = new Dexie(name);
    v1.version(1).stores({ settings: 'key' });
    await v1.table('settings').put({ key: 'theme', value: 'night' });
    v1.close();
    const logbook = await openLogbook({ name, clock: fixedClock });
    opened.push(logbook);
    expect(logbook.schemaVersion).toBe(6);
    expect(await logbook.readSettings()).toEqual({ theme: 'night' });
    expect(await logbook.aircraftCount()).toBe(0);
  });

  it('upgrades a version 2 database, keeping aircraft and flights and adding empty packs', async () => {
    const name = 'test-logbook-v2-upgrade';
    const v2 = new Dexie(name);
    v2.version(1).stores({ settings: 'key' });
    v2.version(2).stores({
      aircraft: '++id',
      gear: '++id',
      flights: '++id, aircraftId',
      maintenance: '++id, aircraftId, gearId',
    });
    await v2.table('aircraft').put({
      name: 'Nazgul',
      kind: 'fpv',
      note: '',
      retired: false,
      addedAt: 'x',
    });
    await v2.table('flights').put({ aircraftId: 1 });
    v2.close();
    const logbook = await openLogbook({ name, clock: fixedClock });
    opened.push(logbook);
    expect(logbook.schemaVersion).toBe(6);
    expect((await logbook.aircraft(1))?.name).toBe('Nazgul');
    expect((await logbook.packList()).charged).toEqual([]);
    expect(await logbook.addPacks({ count: 1 })).toEqual([1]);
  });

  it('starts with Day settings on a new device', async () => {
    const logbook = await fresh();
    expect(await logbook.readSettings()).toEqual({ theme: 'day' });
  });

  it('keeps a settings change across reopening the same database', async () => {
    const first = await openLogbook({
      name: 'test-logbook-reopen',
      clock: fixedClock,
    });
    await first.updateSettings({ theme: 'night' });
    first.close();
    const reopened = await openLogbook({
      name: 'test-logbook-reopen',
      clock: fixedClock,
    });
    opened.push(reopened);
    expect(await reopened.readSettings()).toEqual({ theme: 'night' });
  });

  it('notifies subscribers after a change, and stops after unsubscribe', async () => {
    const logbook = await fresh();
    let calls = 0;
    const unsubscribe = logbook.subscribe(() => calls++);
    await logbook.updateSettings({ theme: 'night' });
    await waitFor(() => calls === 1);
    unsubscribe();
    await logbook.updateSettings({ theme: 'day' });
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(1);
  });

  it('does not notify a subscriber of another logbook database', async () => {
    const mine = await fresh();
    const other = await fresh();
    let calls = 0;
    mine.subscribe(() => calls++);
    await other.updateSettings({ theme: 'night' });
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(0);
  });
});

describe('storage protection', () => {
  it('reports unsupported when the browser has no storage manager', async () => {
    const logbook = await fresh(null);
    expect(await logbook.storageStatus()).toBe('unsupported');
    expect(await logbook.requestPersistence()).toBe('unsupported');
  });

  it('asks the browser to persist and reports protected when granted', async () => {
    const storage = fakeStorage({ grant: true });
    const logbook = await fresh(storage);
    expect(await logbook.storageStatus()).toBe('not-protected');
    expect(await logbook.requestPersistence()).toBe('protected');
    expect(storage.persistCalls).toBe(1);
    expect(await logbook.storageStatus()).toBe('protected');
  });

  it('reports not-protected when the browser refuses', async () => {
    const logbook = await fresh(fakeStorage({ grant: false }));
    expect(await logbook.requestPersistence()).toBe('not-protected');
  });

  it('does not ask again once storage is already persisted', async () => {
    const storage = fakeStorage({ grant: true, already: true });
    const logbook = await fresh(storage);
    expect(await logbook.requestPersistence()).toBe('protected');
    expect(storage.persistCalls).toBe(0);
  });
});

function fakeStorage({ grant, already = false }: { grant: boolean; already?: boolean }) {
  let persisted = already;
  const fake = {
    persistCalls: 0,
    persisted: async () => persisted,
    persist: async () => {
      fake.persistCalls++;
      persisted = grant;
      return grant;
    },
  };
  return fake;
}

async function waitFor(condition: () => boolean, timeoutMs = 500): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 5));
  }
}
