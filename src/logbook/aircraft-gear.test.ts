import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { LogbookDb } from './db';
import { openLogbook, type Logbook } from './index';

const fixedClock = { now: () => new Date('2026-11-30T09:00:00Z') };
let opened: Logbook[] = [];
let dbCount = 0;

let currentName = '';

async function fresh(): Promise<Logbook> {
  currentName = `test-aircraft-gear-${++dbCount}`;
  const logbook = await openLogbook({ name: currentName, clock: fixedClock, storage: null });
  opened.push(logbook);
  return logbook;
}

/**
 * Writes history rows straight into the tables until the flight (04) and maintenance (10)
 * commands exist; then these helpers switch to those commands.
 */
async function withRawDb(write: (db: LogbookDb) => Promise<unknown>): Promise<void> {
  const db = new LogbookDb(currentName);
  await write(db);
  db.close();
}
const recordFlight = (aircraftId: number) => withRawDb((db) => db.flights.add({ aircraftId } as never));
const recordMaintenance = (entry: { aircraftId?: number; gearId?: number }) =>
  withRawDb((db) => db.maintenance.add(entry as never));

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

describe('aircraft', () => {
  it('adds an aircraft with a name, kind and note', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Nazgul 5', kind: 'fpv', note: '6S freestyle' });
    expect(await logbook.aircraft(id)).toMatchObject({
      id,
      name: 'Nazgul 5',
      kind: 'fpv',
      note: '6S freestyle',
      retired: false,
      addedAt: '2026-11-30T09:00:00.000Z',
    });
  });
});

describe('editing aircraft', () => {
  it('changes name, kind and note anytime, trimming text', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    await logbook.editAircraft(id, { name: '  Nazgul 5 V3 ', kind: 'camera', note: 'GoPro mount ' });
    expect(await logbook.aircraft(id)).toMatchObject({ name: 'Nazgul 5 V3', kind: 'camera', note: 'GoPro mount' });
  });

  it('refuses an empty name', async () => {
    const logbook = await fresh();
    await expect(logbook.addAircraft({ name: '  ', kind: 'fpv' })).rejects.toThrow(/name/i);
    const id = await logbook.addAircraft({ name: 'Mini 4', kind: 'camera' });
    await expect(logbook.editAircraft(id, { name: '' })).rejects.toThrow(/name/i);
    expect((await logbook.aircraft(id))?.name).toBe('Mini 4');
  });

  it('retires and un-retires an aircraft', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Mini 4', kind: 'camera' });
    await logbook.setAircraftRetired(id, true);
    expect((await logbook.aircraft(id))?.retired).toBe(true);
    await logbook.setAircraftRetired(id, false);
    expect((await logbook.aircraft(id))?.retired).toBe(false);
  });
});

describe('missing items', () => {
  it('refuses to edit or retire an aircraft or gear item that is not there', async () => {
    const logbook = await fresh();
    await expect(logbook.editAircraft(99, { name: 'Ghost' })).rejects.toThrow(/not found/i);
    await expect(logbook.setAircraftRetired(99, true)).rejects.toThrow(/not found/i);
    await expect(logbook.editGear(99, { note: 'x' })).rejects.toThrow(/not found/i);
    await expect(logbook.setGearRetired(99, true)).rejects.toThrow(/not found/i);
  });

  it('accepts an edit that changes nothing', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Same', kind: 'fpv' });
    await logbook.editAircraft(id, { name: 'Same', kind: 'fpv' });
    await logbook.setAircraftRetired(id, false);
  });
});

describe('deleting aircraft', () => {
  it('deletes an aircraft that has no flights and no maintenance entries', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Typo quad', kind: 'fpv' });
    expect((await logbook.aircraft(id))?.deletable).toBe(true);
    await logbook.deleteAircraft(id);
    expect(await logbook.aircraft(id)).toBeUndefined();
  });

  it('refuses to delete an aircraft with a flight; it can only be retired', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Flown quad', kind: 'fpv' });
    await recordFlight(id);
    expect((await logbook.aircraft(id))?.deletable).toBe(false);
    expect((await logbook.aircraftGearList()).aircraft[0].items[0].deletable).toBe(false);
    await expect(logbook.deleteAircraft(id)).rejects.toThrow(/retire/i);
    expect(await logbook.aircraft(id)).toBeDefined();
  });

  it('refuses to delete an aircraft with a maintenance entry', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Fixed quad', kind: 'fpv' });
    await recordMaintenance({ aircraftId: id });
    expect((await logbook.aircraft(id))?.deletable).toBe(false);
    await expect(logbook.deleteAircraft(id)).rejects.toThrow(/retire/i);
  });

  it("is not blocked by another aircraft's history", async () => {
    const logbook = await fresh();
    const flown = await logbook.addAircraft({ name: 'Flown', kind: 'fpv' });
    const spare = await logbook.addAircraft({ name: 'Spare', kind: 'fpv' });
    await recordFlight(flown);
    await logbook.deleteAircraft(spare);
    expect(await logbook.aircraftCount()).toBe(1);
  });
});

describe('gear', () => {
  it('adds gear with a name, category and note', async () => {
    const logbook = await fresh();
    const id = await logbook.addGear({ name: ' Boxer ', category: 'radio', note: 'ELRS' });
    expect(await logbook.gear(id)).toMatchObject({
      id,
      name: 'Boxer',
      category: 'radio',
      note: 'ELRS',
      retired: false,
      deletable: true,
      addedAt: '2026-11-30T09:00:00.000Z',
    });
  });

  it('edits, retires and un-retires gear', async () => {
    const logbook = await fresh();
    const id = await logbook.addGear({ name: 'Goggles', category: 'goggles' });
    await logbook.editGear(id, { name: 'Goggles 3', category: 'other', note: 'spare' });
    await logbook.setGearRetired(id, true);
    expect(await logbook.gear(id)).toMatchObject({ name: 'Goggles 3', category: 'other', note: 'spare', retired: true });
    await logbook.setGearRetired(id, false);
    expect((await logbook.gear(id))?.retired).toBe(false);
    await expect(logbook.editGear(id, { name: ' ' })).rejects.toThrow(/name/i);
  });

  it('deletes unused gear but refuses gear with a maintenance entry', async () => {
    const logbook = await fresh();
    const spare = await logbook.addGear({ name: 'Spare charger', category: 'charger' });
    const used = await logbook.addGear({ name: 'Radio', category: 'radio' });
    await recordMaintenance({ gearId: used });
    expect((await logbook.gear(used))?.deletable).toBe(false);
    const listed = (await logbook.aircraftGearList()).gear.flatMap((g) => g.items);
    expect(listed.map((g) => [g.name, g.deletable])).toEqual([['Radio', false], ['Spare charger', true]]);
    await expect(logbook.deleteGear(used)).rejects.toThrow(/retire/i);
    await logbook.deleteGear(spare);
    expect(await logbook.gear(spare)).toBeUndefined();
    expect(await logbook.gear(used)).toBeDefined();
  });
});

describe('the Aircraft & gear list', () => {
  it('groups aircraft FPV then Camera and gear by category, each group A–Z, with retired items apart', async () => {
    const logbook = await fresh();
    await logbook.addAircraft({ name: 'mini 4', kind: 'camera' });
    await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    await logbook.addAircraft({ name: 'Avata', kind: 'camera' });
    await logbook.addAircraft({ name: 'apex 10', kind: 'fpv' });
    await logbook.addAircraft({ name: 'Apex 9', kind: 'fpv' });
    const oldQuad = await logbook.addAircraft({ name: 'Old quad', kind: 'fpv' });
    await logbook.setAircraftRetired(oldQuad, true);
    await logbook.addGear({ name: 'Spare', category: 'other' });
    await logbook.addGear({ name: 'Zorro', category: 'radio' });
    await logbook.addGear({ name: 'Boxer', category: 'radio' });
    await logbook.addGear({ name: 'Goggles 3', category: 'goggles' });
    const oldCharger = await logbook.addGear({ name: 'Old charger', category: 'charger' });
    await logbook.setGearRetired(oldCharger, true);

    const list = await logbook.aircraftGearList();
    const names = <T extends { name: string }>(items: T[]) => items.map((item) => item.name);
    expect(list.aircraft.map((g) => [g.kind, names(g.items)])).toEqual([
      ['fpv', ['Apex 9', 'apex 10', 'Nazgul']],
      ['camera', ['Avata', 'mini 4']],
    ]);
    expect(list.gear.map((g) => [g.category, names(g.items)])).toEqual([
      ['radio', ['Boxer', 'Zorro']],
      ['goggles', ['Goggles 3']],
      ['other', ['Spare']],
    ]);
    expect(names(list.retired.aircraft)).toEqual(['Old quad']);
    expect(names(list.retired.gear)).toEqual(['Old charger']);
  });

  it('is empty on a new device', async () => {
    const logbook = await fresh();
    expect(await logbook.aircraftGearList()).toEqual({ aircraft: [], gear: [], retired: { aircraft: [], gear: [] } });
  });
});

describe('first run', () => {
  it('counts aircraft so Fly can tell a first run', async () => {
    const logbook = await fresh();
    expect(await logbook.aircraftCount()).toBe(0);
    await logbook.addAircraft({ name: 'Avata', kind: 'camera' });
    expect(await logbook.aircraftCount()).toBe(1);
  });

  it('counts only active aircraft, so retiring the last one brings the first-run button back', async () => {
    const logbook = await fresh();
    const id = await logbook.addAircraft({ name: 'Avata', kind: 'camera' });
    await logbook.setAircraftRetired(id, true);
    expect(await logbook.aircraftCount()).toBe(0);
  });
});
