import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T09:00:00Z');
const clock = { now: () => now };
const at = (hhmm: string) => (now = new Date(`2026-11-30T${hhmm}:00Z`));
let opened: Logbook[] = [];
let dbCount = 0;
let currentName = '';

async function fresh(): Promise<Logbook> {
  at('09:00');
  currentName = `test-field-${++dbCount}`;
  const logbook = await openLogbook({ name: currentName, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** An aircraft, a spot and `count` Charged packs that fit the aircraft. */
async function setup(count = 3) {
  const logbook = await fresh();
  const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const spot = await logbook.addSpot({ name: 'Back field' });
  const packs = count > 0 ? await logbook.addPacks({ count, fits: [aircraft] }) : [];
  for (const n of packs) await logbook.setPackState(n, 'charged');
  return { logbook, aircraft, spot, packs };
}

describe('spots', () => {
  it('saves spots, lists them A-Z and refuses an empty name', async () => {
    const logbook = await fresh();
    await logbook.addSpot({ name: 'Pier' });
    await logbook.addSpot({ name: '  Airfield ' });
    expect((await logbook.spots()).map((s) => s.name)).toEqual(['Airfield', 'Pier']);
    await expect(logbook.addSpot({ name: '  ' })).rejects.toThrow(/name/i);
  });

  it('finds the nearest saved spot with coordinates, within range only', async () => {
    const logbook = await fresh();
    await logbook.addSpot({ name: 'No coordinates' });
    await logbook.addSpot({ name: 'Far', lat: 41, lon: -73 });
    await logbook.addSpot({ name: 'Near', lat: 40.001, lon: -74 });
    await logbook.addSpot({ name: 'Nearer', lat: 40.0002, lon: -74.0001 });
    expect((await logbook.nearestSpot(40, -74))?.name).toBe('Nearer');
    expect(await logbook.nearestSpot(10, 10)).toBeUndefined();
  });
});

describe('sessions', () => {
  it('starts a Recreational session at a spot and shows it as the running one', async () => {
    const { logbook, spot } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    const state = await logbook.fieldState();
    expect(state.session).toMatchObject({ id, mode: 'recreational', startedAt: '2026-11-30T09:00:00.000Z' });
    expect(state.session?.spot.name).toBe('Back field');
    expect(state.flight).toBeUndefined();
    expect(state.flights).toEqual([]);
  });

  it('starting again at the same spot keeps the running session', async () => {
    const { logbook, spot } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    expect(await logbook.startSession({ spotId: spot })).toBe(id);
  });

  it('starting at another spot ends the running one at that moment', async () => {
    const { logbook, spot } = await setup();
    const other = await logbook.addSpot({ name: 'Pier' });
    const first = await logbook.startSession({ spotId: spot });
    at('10:30');
    const second = await logbook.startSession({ spotId: other });
    expect(second).not.toBe(first);
    const state = await logbook.fieldState();
    expect(state.session?.id).toBe(second);
    expect(state.session?.spot.name).toBe('Pier');
    expect(await logbook.sessionEnd(first)).toEqual({ endedAt: '2026-11-30T10:30:00.000Z', reason: 'another-spot' });
  });

  it("won't start at another spot while a flight runs", async () => {
    const { logbook, spot, aircraft, packs } = await setup();
    const other = await logbook.addSpot({ name: 'Pier' });
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    await expect(logbook.startSession({ spotId: other })).rejects.toThrow(/stop/i);
    expect((await logbook.fieldState()).session?.spot.name).toBe('Back field');
  });

  it('End ends the session; with no flight running it needs no stop details', async () => {
    const { logbook, spot } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    at('11:00');
    await logbook.endSession();
    expect((await logbook.fieldState()).session).toBeUndefined();
    expect(await logbook.sessionEnd(id)).toEqual({ endedAt: '2026-11-30T11:00:00.000Z', reason: 'end' });
  });

  it('refuses a flight with no session, and a session at a spot that is gone', async () => {
    const { logbook, aircraft, packs } = await setup();
    await expect(logbook.startFlight({ aircraftId: aircraft, packId: packs[0] })).rejects.toThrow(/session/i);
    await expect(logbook.startSession({ spotId: 999 })).rejects.toThrow(/spot/i);
  });
});

describe('the pack suggestion', () => {
  it('suggests the least recently flown Charged pack that fits, never-flown first', async () => {
    const { logbook, aircraft, spot, packs } = await setup(3);
    await logbook.startSession({ spotId: spot });
    // fly pack 1 then pack 2; pack 3 never flew
    for (const [start, stop, pack] of [
      ['09:00', '09:05', packs[0]],
      ['09:10', '09:15', packs[1]],
    ] as const) {
      at(start);
      await logbook.startFlight({ aircraftId: aircraft, packId: pack });
      at(stop);
      await logbook.stopFlight({});
      await logbook.setPackState(pack, 'charged'); // back on the charger: Used -> Charged
    }
    at('09:20');
    expect((await logbook.startSuggestion()).pack?.number).toBe(packs[2]);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[2] });
    at('09:25');
    await logbook.stopFlight({});
    await logbook.setPackState(packs[2], 'charged');
    // all flown: pack 1 flew longest ago
    expect((await logbook.startSuggestion()).pack?.number).toBe(packs[0]);
  });

  it('skips Charged packs that do not fit and falls back to a fitting Used pack', async () => {
    const { logbook, aircraft } = await setup(0);
    const [doesNotFit] = await logbook.addPacks({ count: 1 });
    await logbook.setPackState(doesNotFit, 'charged');
    const [used] = await logbook.addPacks({ count: 1, fits: [aircraft] });
    await logbook.setPackState(used, 'charged');
    await logbook.setPackState(used, 'used');
    const suggestion = await logbook.startSuggestion();
    expect(suggestion.pack?.number).toBe(used);
    expect(suggestion.pack?.chargeState).toBe('used');
  });

  it('suggests nothing when no Charged or Used pack fits, and ignores Storage and Retired', async () => {
    const { logbook, aircraft } = await setup(0);
    const [, retired] = await logbook.addPacks({ count: 2, fits: [aircraft] });
    await logbook.setPackState(retired, 'retired');
    expect((await logbook.startSuggestion()).pack).toBeUndefined();
  });

  it('lists the picker with fitting packs first (Charged, then Used, then Storage), then the rest', async () => {
    const { logbook, aircraft } = await setup(0);
    const [a, b, c, d, e] = await logbook.addPacks({ count: 5 });
    await logbook.setPackFits(b, [aircraft]);
    await logbook.setPackFits(c, [aircraft]);
    await logbook.setPackFits(d, [aircraft]);
    await logbook.setPackState(a, 'charged'); // does not fit
    await logbook.setPackState(c, 'charged');
    await logbook.setPackState(d, 'charged');
    await logbook.setPackState(d, 'used');
    await logbook.setPackState(e, 'retired');
    const { packs } = await logbook.startSuggestion();
    expect(packs.map((p) => [p.number, p.fit])).toEqual([
      [c, true],
      [d, true],
      [b, true], // Storage, fits
      [a, false],
    ]);
  });

  it('suggests the aircraft of the last flight, else the first active aircraft by name', async () => {
    const { logbook, aircraft, spot, packs } = await setup(2);
    const mini = await logbook.addAircraft({ name: 'Aaa Mini', kind: 'camera' });
    expect((await logbook.startSuggestion()).aircraft?.id).toBe(mini); // none flown yet: first A-Z
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at('09:05');
    await logbook.stopFlight({});
    expect((await logbook.startSuggestion()).aircraft?.id).toBe(aircraft);
    await logbook.setAircraftRetired(aircraft, true);
    expect((await logbook.startSuggestion()).aircraft?.id).toBe(mini);
  });

  it('suggests for the aircraft the pilot picked instead', async () => {
    const { logbook, aircraft, packs } = await setup(1);
    const mini = await logbook.addAircraft({ name: 'Mini', kind: 'camera' });
    const [miniPack] = await logbook.addPacks({ count: 1, fits: [mini] });
    await logbook.setPackState(miniPack, 'charged');
    const suggestion = await logbook.startSuggestion(mini);
    expect(suggestion.aircraft?.id).toBe(mini);
    expect(suggestion.pack?.number).toBe(miniPack);
    expect((await logbook.startSuggestion(aircraft)).pack?.number).toBe(packs[0]);
  });

  it('has no aircraft to suggest on a fresh logbook', async () => {
    const logbook = await fresh();
    expect(await logbook.startSuggestion()).toEqual({ aircraft: undefined, pack: undefined, packs: [] });
  });
});

describe('Start', () => {
  it('stores the running flight as its start time, with aircraft and pack', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    at('09:07');
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    const { flight } = await logbook.fieldState();
    expect(flight).toMatchObject({ startedAt: '2026-11-30T09:07:00.000Z', fits: true, startedOn: 'charged' });
    expect(flight?.aircraft.name).toBe('Nazgul');
    expect(flight?.pack.number).toBe(packs[0]);
  });

  it('survives closing and reopening the database', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    logbook.close();
    at('09:30');
    const again = await openLogbook({ name: currentName, clock, storage: null });
    opened.push(again);
    const { flight, session } = await again.fieldState();
    expect(session?.spot.name).toBe('Back field');
    expect(flight?.startedAt).toBe('2026-11-30T09:00:00.000Z');
  });

  it('refuses a second flight while one runs, and a retired pack or aircraft', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    await expect(logbook.startFlight({ aircraftId: aircraft, packId: packs[1] })).rejects.toThrow(/already/i);
    at('09:05');
    await logbook.stopFlight({});
    await logbook.setPackState(packs[1], 'retired');
    await expect(logbook.startFlight({ aircraftId: aircraft, packId: packs[1] })).rejects.toThrow(/retired/i);
    await logbook.setAircraftRetired(aircraft, true);
    await expect(logbook.startFlight({ aircraftId: aircraft, packId: packs[2] })).rejects.toThrow(/retired/i);
  });

  it('on a Used pack adds no cycle, flags the start, and never blocks', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.setPackState(packs[0], 'used');
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    const { flight } = await logbook.fieldState();
    expect(flight?.startedOn).toBe('used');
    expect(await logbook.pack(packs[0])).toMatchObject({ cycles: 0, chargeState: 'used' });
  });

  it('flags a pack that does not fit, and "fits from now on" adds the fit', async () => {
    const { logbook, aircraft, spot } = await setup(0);
    const [stray] = await logbook.addPacks({ count: 1 });
    await logbook.setPackState(stray, 'charged');
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: stray });
    expect((await logbook.fieldState()).flight?.fits).toBe(false);
    await logbook.addPackFit(stray, aircraft);
    expect((await logbook.fieldState()).flight?.fits).toBe(true);
    expect((await logbook.pack(stray))?.fits).toEqual([aircraft]);
    await logbook.addPackFit(stray, aircraft); // twice is harmless
    expect((await logbook.pack(stray))?.fits).toEqual([aircraft]);
  });
});

describe('Stop', () => {
  it('writes the end, crash flag and note and sets the pack to Used in one step', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at('09:06');
    await logbook.stopFlight({ crash: true, note: '  clipped a branch ' });
    const state = await logbook.fieldState();
    expect(state.flight).toBeUndefined();
    expect(state.flights).toHaveLength(1);
    expect(state.flights[0]).toMatchObject({
      endedAt: '2026-11-30T09:06:00.000Z',
      durationSeconds: 360,
      crash: true,
      note: 'clipped a branch',
    });
    expect(await logbook.pack(packs[0])).toMatchObject({ chargeState: 'used', cycles: 0 });
  });

  it('leaves everything unchanged when the end time is wrong', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    at('09:10');
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at('09:20');
    await expect(logbook.stopFlight({ endedAt: new Date('2026-11-30T09:05:00Z') })).rejects.toThrow(/before/i);
    await expect(logbook.stopFlight({ endedAt: new Date('2026-11-30T09:30:00Z') })).rejects.toThrow(/future|later/i);
    expect((await logbook.fieldState()).flight).toBeDefined();
    expect((await logbook.pack(packs[0]))?.chargeState).toBe('charged');
  });

  it('refuses when nothing runs', async () => {
    const { logbook, spot } = await setup();
    await logbook.startSession({ spotId: spot });
    await expect(logbook.stopFlight({})).rejects.toThrow(/no flight/i);
  });

  it('lists this session flights newest first and not those of an earlier session', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const other = await logbook.addSpot({ name: 'Pier' });
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at('09:05');
    await logbook.stopFlight({});
    at('09:10');
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[1] });
    at('09:20');
    await logbook.stopFlight({});
    expect((await logbook.fieldState()).flights.map((f) => f.pack.number)).toEqual([packs[1], packs[0]]);
    at('09:30');
    await logbook.startSession({ spotId: other });
    expect((await logbook.fieldState()).flights).toEqual([]);
  });
});

describe('End with a running flight', () => {
  it('stops the flight first with the given crash, note and end time, then ends the session', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    at('09:00');
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at('09:20');
    await logbook.endSession({ crash: true, note: 'low battery', endedAt: new Date('2026-11-30T09:15:00Z') });
    expect((await logbook.fieldState()).session).toBeUndefined();
    expect(await logbook.sessionEnd(id)).toEqual({ endedAt: '2026-11-30T09:20:00.000Z', reason: 'end' });
    expect(await logbook.pack(packs[0])).toMatchObject({ chargeState: 'used' });
    const flights = await logbook.sessionFlights(id);
    expect(flights[0]).toMatchObject({ endedAt: '2026-11-30T09:15:00.000Z', crash: true, note: 'low battery' });
  });

  it('defaults the end time to now and records no crash', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at('09:12');
    await logbook.endSession();
    expect((await logbook.sessionFlights(id))[0]).toMatchObject({ endedAt: '2026-11-30T09:12:00.000Z', crash: false });
  });

  it('keeps the session running when the stop details are wrong', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    at('09:10');
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    await expect(logbook.endSession({ endedAt: new Date('2026-11-30T09:00:00Z') })).rejects.toThrow(/before/i);
    const state = await logbook.fieldState();
    expect(state.session).toBeDefined();
    expect(state.flight).toBeDefined();
  });

  it('refuses to end when no session runs', async () => {
    const logbook = await fresh();
    await expect(logbook.endSession()).rejects.toThrow(/no session/i);
  });
});

describe('schema version 4', () => {
  it('upgrades a version 3 database and keeps its aircraft, packs and flights', async () => {
    const name = `test-field-upgrade-${++dbCount}`;
    const old = new Dexie(name);
    old.version(1).stores({ settings: 'key' });
    old.version(2).stores({
      aircraft: '++id',
      gear: '++id',
      flights: '++id, aircraftId',
      maintenance: '++id, aircraftId, gearId',
    });
    old.version(3).stores({ packs: 'number, chargeState, *fits', counters: 'name', flights: '++id, aircraftId, packId' });
    await old.open();
    await old.table('aircraft').add({ name: 'Old', kind: 'fpv', note: '', retired: false, addedAt: '2026-01-01T00:00:00.000Z' });
    await old.table('flights').add({ aircraftId: 1, packId: 1 });
    old.close();

    const logbook = await openLogbook({ name, clock, storage: null });
    opened.push(logbook);
    expect(logbook.schemaVersion).toBe(6);
    expect((await logbook.aircraftGearList()).aircraft[0].items[0].name).toBe('Old');
    expect(await logbook.spots()).toEqual([]);
    expect((await logbook.fieldState()).session).toBeUndefined();
    const spot = await logbook.addSpot({ name: 'Field' });
    expect(await logbook.startSession({ spotId: spot })).toBeGreaterThan(0);
  });
});
