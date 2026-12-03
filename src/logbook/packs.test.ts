import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { LogbookDb, type ChargeState } from './db';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T09:00:00Z');
const clock = { now: () => now };
let opened: Logbook[] = [];
let dbCount = 0;
let currentName = '';

async function fresh(): Promise<Logbook> {
  now = new Date('2026-11-30T09:00:00Z');
  currentName = `test-packs-${++dbCount}`;
  const logbook = await openLogbook({
    name: currentName,
    clock,
    storage: null,
  });
  opened.push(logbook);
  return logbook;
}

/** Flights get their commands in ticket 04; until then write the row straight into the table. */
async function recordFlight(aircraftId: number, packId: number) {
  const db = new LogbookDb(currentName);
  await db.flights.add({ aircraftId, packId } as never);
  db.close();
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

describe('pack numbers', () => {
  it('numbers a batch consecutively from 1', async () => {
    const logbook = await fresh();
    expect(await logbook.addPacks({ count: 3 })).toEqual([1, 2, 3]);
    expect(await logbook.addPacks({ count: 2 })).toEqual([4, 5]);
  });

  it('never reuses a number, even after the highest pack is deleted', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 3 });
    await logbook.deletePack(3);
    await logbook.deletePack(1);
    expect(await logbook.addPacks({ count: 1 })).toEqual([4]);
    expect((await logbook.packList()).storage.map((p) => p.number)).toEqual([2, 4]);
  });

  it('refuses a count below 1 or a fraction and adds nothing', async () => {
    const logbook = await fresh();
    await expect(logbook.addPacks({ count: 0 })).rejects.toThrow(/how many/i);
    await expect(logbook.addPacks({ count: 1.5 })).rejects.toThrow(/how many/i);
    expect(await logbook.addPacks({ count: 1 })).toEqual([1]);
  });

  it('does not let the number be edited', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.editPack(1, { number: 9, cells: 4 } as never);
    expect(await logbook.pack(9)).toBeUndefined();
    expect((await logbook.pack(1))?.cells).toBe(4);
  });
});

describe('adding packs', () => {
  it('starts in Storage with 0 cycles and age counted from today', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1, cells: 6, capacity: 1300 });
    expect(await logbook.pack(1)).toMatchObject({
      number: 1,
      chargeState: 'storage',
      cycles: 0,
      cells: 6,
      capacity: 1300,
      fits: [],
      ageDays: 0,
      addedAt: '2026-11-30T09:00:00.000Z',
    });
    now = new Date('2026-12-05T09:00:00Z');
    expect((await logbook.pack(1))?.ageDays).toBe(5);
  });

  it('gives every pack in the batch the same cells, capacity and fits', async () => {
    const logbook = await fresh();
    const a = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    await logbook.addPacks({ count: 2, cells: 4, fits: [a] });
    expect((await logbook.pack(2))?.fits).toEqual([a]);
    expect((await logbook.pack(2))?.cells).toBe(4);
  });

  it('leaves cells and capacity empty when not given and rejects out-of-range values', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    expect((await logbook.pack(1))?.cells).toBeUndefined();
    await expect(logbook.addPacks({ count: 1, cells: 7 })).rejects.toThrow(/cells/i);
    await expect(logbook.addPacks({ count: 1, cells: 0 })).rejects.toThrow(/cells/i);
    await expect(logbook.addPacks({ count: 1, capacity: -5 })).rejects.toThrow(/capacity/i);
  });
});

describe('cycle rule', () => {
  const cases: [ChargeState, ChargeState, number][] = [
    ['used', 'charged', 1],
    ['used', 'storage', 1],
    ['storage', 'charged', 0],
    ['charged', 'used', 0],
    ['charged', 'storage', 0],
    ['storage', 'used', 0],
    ['used', 'retired', 0],
    ['charged', 'retired', 0],
    ['storage', 'retired', 0],
  ];
  it.each(cases)('%s -> %s adds %i cycles', async (from, to, added) => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.setPackState(1, from);
    const before = (await logbook.pack(1))!.cycles;
    await logbook.setPackState(1, to);
    expect(await logbook.pack(1)).toMatchObject({
      chargeState: to,
      cycles: before + added,
    });
  });

  it('counts each recharge: Used -> Charged -> Used -> Storage is two cycles', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    for (const state of ['charged', 'used', 'storage', 'charged', 'used', 'charged'] as const) {
      await logbook.setPackState(1, state);
    }
    expect((await logbook.pack(1))?.cycles).toBe(2);
  });

  it('setting the state a pack is already in changes nothing', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.setPackState(1, 'used');
    await logbook.setPackState(1, 'used');
    await logbook.setPackState(1, 'used');
    expect((await logbook.pack(1))?.cycles).toBe(0);
  });

  it('keeps a Retired pack Retired for good', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.setPackState(1, 'used');
    await logbook.setPackState(1, 'retired');
    for (const state of ['charged', 'used', 'storage'] as const) {
      await expect(logbook.setPackState(1, state)).rejects.toThrow(/retired/i);
    }
    expect(await logbook.pack(1)).toMatchObject({
      chargeState: 'retired',
      cycles: 0,
    });
  });

  it('refuses a pack that is not there', async () => {
    const logbook = await fresh();
    await expect(logbook.setPackState(5, 'used')).rejects.toThrow(/not found/i);
  });

  it('knows the state a tap moves a pack to', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    expect((await logbook.pack(1))?.nextState).toBe('charged'); // Storage
    await logbook.advancePack(1);
    expect((await logbook.pack(1))?.nextState).toBe('used'); // Charged
    await logbook.advancePack(1);
    expect((await logbook.pack(1))?.nextState).toBe('charged'); // Used
    await logbook.advancePack(1);
    expect((await logbook.pack(1))?.cycles).toBe(1);
    await logbook.setPackState(1, 'retired');
    expect((await logbook.pack(1))?.nextState).toBeUndefined();
    await expect(logbook.advancePack(1)).rejects.toThrow(/retired/i);
  });
});

describe('the pack list', () => {
  it('sections by state, ordered by number, with Retired apart', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 5 });
    await logbook.setPackState(4, 'charged');
    await logbook.setPackState(2, 'charged');
    await logbook.setPackState(3, 'used');
    await logbook.setPackState(5, 'retired');
    const list = await logbook.packList();
    const numbers = (packs: { number: number }[]) => packs.map((p) => p.number);
    expect(numbers(list.charged)).toEqual([2, 4]);
    expect(numbers(list.used)).toEqual([3]);
    expect(numbers(list.storage)).toEqual([1]);
    expect(numbers(list.retired)).toEqual([5]);
  });
});

describe('fits', () => {
  it('edit from the pack side and show from the aircraft side', async () => {
    const logbook = await fresh();
    const a = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    const b = await logbook.addAircraft({ name: 'Mini 4', kind: 'camera' });
    await logbook.addPacks({ count: 2 });
    await logbook.setPackFits(1, [a, b]);
    await logbook.setPackFits(2, [b]);
    expect((await logbook.pack(1))?.fits).toEqual([a, b]);
    expect((await logbook.packsForAircraft(a)).map((p) => [p.number, p.fit])).toEqual([
      [1, true],
      [2, false],
    ]);
    expect((await logbook.packsForAircraft(b)).map((p) => p.fit)).toEqual([true, true]);
  });

  it('edit from the aircraft side and show on the pack side', async () => {
    const logbook = await fresh();
    const a = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    const b = await logbook.addAircraft({ name: 'Mini 4', kind: 'camera' });
    await logbook.addPacks({ count: 3, fits: [b] });
    await logbook.setAircraftFits(a, [1, 3]);
    expect((await logbook.pack(1))?.fits).toEqual([b, a].sort((x, y) => x - y));
    expect((await logbook.pack(2))?.fits).toEqual([b]);
    await logbook.setAircraftFits(b, [2]);
    expect((await logbook.pack(1))?.fits).toEqual([a]);
    expect((await logbook.pack(2))?.fits).toEqual([b]);
    expect((await logbook.pack(3))?.fits).toEqual([a]);
  });

  it('ignores duplicate ids and keeps fits sorted', async () => {
    const logbook = await fresh();
    const a = await logbook.addAircraft({ name: 'A', kind: 'fpv' });
    const b = await logbook.addAircraft({ name: 'B', kind: 'fpv' });
    await logbook.addPacks({ count: 1 });
    await logbook.setPackFits(1, [b, a, b]);
    expect((await logbook.pack(1))?.fits).toEqual([a, b]);
  });

  it("leaves Retired packs out of an aircraft's list and out of its edits", async () => {
    const logbook = await fresh();
    const a = await logbook.addAircraft({ name: 'A', kind: 'fpv' });
    await logbook.addPacks({ count: 2, fits: [a] });
    await logbook.setPackState(2, 'retired');
    expect((await logbook.packsForAircraft(a)).map((p) => p.number)).toEqual([1]);
    await logbook.setAircraftFits(a, []);
    expect((await logbook.pack(1))?.fits).toEqual([]);
    expect((await logbook.pack(2))?.fits).toEqual([a]);
  });

  it('are dropped from packs when their aircraft is deleted', async () => {
    const logbook = await fresh();
    const a = await logbook.addAircraft({ name: 'A', kind: 'fpv' });
    await logbook.addPacks({ count: 1, fits: [a] });
    await logbook.deleteAircraft(a);
    expect((await logbook.pack(1))?.fits).toEqual([]);
  });

  it('edits cells and capacity, clearing them with null', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1, cells: 6, capacity: 1300 });
    await logbook.editPack(1, { cells: 4 });
    expect(await logbook.pack(1)).toMatchObject({ cells: 4, capacity: 1300 });
    await logbook.editPack(1, { cells: null, capacity: null });
    const pack = await logbook.pack(1);
    expect(pack?.cells).toBeUndefined();
    expect(pack?.capacity).toBeUndefined();
  });
});

describe('editing the cycle count', () => {
  it('sets the count, and later recharges count on from it', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.editPack(1, { cycles: 42 });
    await logbook.setPackState(1, 'used');
    await logbook.setPackState(1, 'charged');
    expect((await logbook.pack(1))?.cycles).toBe(43);
  });

  it('refuses anything but a whole number from 0', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    for (const cycles of [-1, 1.5, NaN]) {
      await expect(logbook.editPack(1, { cycles })).rejects.toThrow(/cycles/i);
    }
    expect((await logbook.pack(1))?.cycles).toBe(0);
  });

  it('brings the Retire? hint back to its usual step when a count is corrected downwards', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.editPack(1, { cycles: 500 });
    await logbook.keepFlying(1);
    await logbook.editPack(1, { cycles: 100 });
    expect((await logbook.pack(1))?.hint).toBeUndefined();
    await logbook.editPack(1, { cycles: 150 });
    expect((await logbook.pack(1))?.hint).toBe('cycles');
  });

  it('keeps a Keep flying dismissal when the count is saved unchanged', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 1 });
    await logbook.editPack(1, { cycles: 160 });
    await logbook.keepFlying(1);
    await logbook.editPack(1, { cycles: 160, cells: 4 });
    expect((await logbook.pack(1))?.hint).toBeUndefined();
  });
});

describe('deleting a pack', () => {
  it('works while it has no flights and reports deletable', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 2 });
    expect((await logbook.pack(1))?.deletable).toBe(true);
    await logbook.deletePack(1);
    expect(await logbook.pack(1)).toBeUndefined();
  });

  it('is refused once the pack has a flight', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 2 });
    await recordFlight(1, 2);
    expect((await logbook.pack(2))?.deletable).toBe(false);
    expect((await logbook.packList()).storage.map((p) => [p.number, p.deletable])).toEqual([
      [1, true],
      [2, false],
    ]);
    await expect(logbook.deletePack(2)).rejects.toThrow(/flights/i);
    expect(await logbook.pack(2)).toBeDefined();
  });
});
