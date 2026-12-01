import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { isBelowMinimums, openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T09:00:00Z');
const clock = { now: () => now };
const at = (hhmm: string) => (now = new Date(`2026-11-30T${hhmm}:00Z`));
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(name = `test-weather-${++dbCount}`): Promise<Logbook> {
  at('09:00');
  const logbook = await openLogbook({ name, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

describe('Part 107 sessions', () => {
  it('stores authorization and purpose on a Part 107 session and drops them on Recreational', async () => {
    const logbook = await fresh();
    const spot = await logbook.addSpot({ name: 'Field' });
    await logbook.startSession({ spotId: spot, mode: 'part107', authorization: ' LAANC 400 ft ', purpose: 'Roof survey, Acme' });
    let session = (await logbook.fieldState()).session!;
    expect(session).toMatchObject({ mode: 'part107', authorization: 'LAANC 400 ft', purpose: 'Roof survey, Acme' });
    await logbook.endSession();
    await logbook.startSession({ spotId: spot, authorization: 'ignored', purpose: 'ignored' });
    session = (await logbook.fieldState()).session!;
    expect(session.mode).toBe('recreational');
    expect(session.authorization).toBeUndefined();
    expect(session.purpose).toBeUndefined();
  });

  it('records a first weather check at setup and none when skipped', async () => {
    const logbook = await fresh();
    const spot = await logbook.addSpot({ name: 'Field' });
    await logbook.startSession({ spotId: spot, mode: 'part107', weather: { wind: 'light', visibility: '3sm-or-more' } });
    expect((await logbook.fieldState()).session!.weather).toHaveLength(1);
    await logbook.endSession();
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    expect((await logbook.fieldState()).session!.weather).toEqual([]);
  });
});

describe('weather checks', () => {
  it('adds timed checks per session, oldest first, and keeps each session apart', async () => {
    const logbook = await fresh();
    const spot = await logbook.addSpot({ name: 'Field' });
    const first = await logbook.startSession({ spotId: spot, mode: 'part107' });
    await logbook.addWeatherCheck({ wind: 'calm', clouds: 'clear' });
    at('10:30');
    await logbook.addWeatherCheck({ wind: 'strong', gusty: true, temperature: 'cold', precipitation: 'rain' });
    const checks = await logbook.weatherChecks(first);
    expect(checks.map((c) => c.at)).toEqual(['2026-11-30T09:00:00.000Z', '2026-11-30T10:30:00.000Z']);
    expect(checks[1]).toMatchObject({ wind: 'strong', gusty: true, temperature: 'cold', precipitation: 'rain' });
    await logbook.endSession();
    const second = await logbook.startSession({ spotId: spot });
    expect(await logbook.weatherChecks(second)).toEqual([]);
    expect(await logbook.weatherChecks(first)).toHaveLength(2);
  });

  it('can add weather until the session ends, never in the future, never empty', async () => {
    const logbook = await fresh();
    const spot = await logbook.addSpot({ name: 'Field' });
    await expect(logbook.addWeatherCheck({ wind: 'calm' })).rejects.toThrow(/session/i);
    await logbook.startSession({ spotId: spot });
    await expect(logbook.addWeatherCheck({})).rejects.toThrow(/at least one/i);
    await expect(logbook.addWeatherCheck({ gusty: false })).rejects.toThrow(/at least one/i);
    await expect(logbook.addWeatherCheck({ wind: 'calm' }, new Date('2026-11-30T09:05:00Z'))).rejects.toThrow(/later than now/i);
    await logbook.addWeatherCheck({ wind: 'calm' }, new Date('2026-11-30T08:55:00Z'));
    await logbook.endSession();
    await expect(logbook.addWeatherCheck({ wind: 'calm' })).rejects.toThrow(/session/i);
  });

  it('flags Under 3 SM or a Low ceiling as below minimums and blocks nothing', async () => {
    expect(isBelowMinimums({ visibility: 'under-3sm' })).toBe(true);
    expect(isBelowMinimums({ clouds: 'low-ceiling' })).toBe(true);
    expect(isBelowMinimums({ visibility: '3sm-or-more', clouds: 'overcast' })).toBe(false);
    expect(isBelowMinimums({})).toBe(false);

    const logbook = await fresh();
    const spot = await logbook.addSpot({ name: 'Field' });
    const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    const [pack] = await logbook.addPacks({ count: 1, fits: [aircraft] });
    await logbook.setPackState(pack, 'charged');
    await logbook.startSession({ spotId: spot, mode: 'part107', weather: { visibility: 'under-3sm' } });
    await logbook.addWeatherCheck({ clouds: 'scattered' });
    const weather = (await logbook.fieldState()).session!.weather;
    expect(weather.map((w) => w.belowMinimums)).toEqual([true, false]);
    await expect(logbook.startFlight({ aircraftId: aircraft, packId: pack })).resolves.toBeGreaterThan(0);
  });
});

describe('spots', () => {
  it('edits name, METAR station and FRIA tick, and clears them again', async () => {
    const logbook = await fresh();
    const id = await logbook.addSpot({ name: 'Field', lat: 40, lon: -74 });
    await logbook.updateSpot(id, { name: ' Back field ', metar: ' kaus ', fria: true });
    expect(await logbook.spot(id)).toMatchObject({ name: 'Back field', metar: 'KAUS', fria: true, lat: 40, lon: -74 });
    await logbook.updateSpot(id, { name: 'Back field', metar: '', fria: false });
    const spot = (await logbook.spot(id))!;
    expect(spot.metar).toBeUndefined();
    expect(spot.fria).toBeUndefined();
    await expect(logbook.updateSpot(id, { name: ' ', fria: false })).rejects.toThrow(/name/i);
    await expect(logbook.updateSpot(id, { name: 'X', metar: 'TOOLONG', fria: false })).rejects.toThrow(/METAR/);
    await expect(logbook.updateSpot(999, { name: 'X', fria: false })).rejects.toThrow(/not found/i);
  });

  it('deletes a spot no session used and keeps one that sessions used', async () => {
    const logbook = await fresh();
    const used = await logbook.addSpot({ name: 'Used' });
    const unused = await logbook.addSpot({ name: 'Unused' });
    await logbook.startSession({ spotId: used });
    const list = await logbook.spotList();
    expect(list.map((s) => [s.name, s.sessionCount, s.deletable])).toEqual([
      ['Unused', 0, true],
      ['Used', 1, false],
    ]);
    await expect(logbook.deleteSpot(used)).rejects.toThrow(/kept/i);
    await logbook.endSession();
    await expect(logbook.deleteSpot(used)).rejects.toThrow(/kept/i);
    await logbook.deleteSpot(unused);
    expect((await logbook.spots()).map((s) => s.name)).toEqual(['Used']);
  });

  it('saves a new spot with a station and FRIA tick', async () => {
    const logbook = await fresh();
    const id = await logbook.addSpot({ name: 'Club', metar: 'kpwm', fria: true });
    expect(await logbook.spot(id)).toMatchObject({ metar: 'KPWM', fria: true });
  });
});

describe('schema version 6', () => {
  it('upgrades a version 4 database, keeping spots, sessions and flights, with an empty weather table', async () => {
    const name = `test-weather-upgrade-${++dbCount}`;
    const old = new Dexie(name);
    old.version(1).stores({ settings: 'key' });
    old.version(2).stores({ aircraft: '++id', gear: '++id', flights: '++id, aircraftId', maintenance: '++id, aircraftId, gearId' });
    old.version(3).stores({ packs: 'number, chargeState, *fits', counters: 'name', flights: '++id, aircraftId, packId' });
    old.version(4).stores({ spots: '++id', sessions: '++id, spotId', flights: '++id, aircraftId, packId, sessionId' });
    await old.open();
    await old.table('spots').add({ name: 'Old field', addedAt: '2026-01-01T00:00:00.000Z' });
    await old.table('sessions').add({ spotId: 1, mode: 'recreational', startedAt: '2026-01-01T10:00:00.000Z', endedAt: '2026-01-01T11:00:00.000Z', endReason: 'end' });
    old.close();

    const logbook = await openLogbook({ name, clock, storage: null });
    opened.push(logbook);
    expect(logbook.schemaVersion).toBe(6);
    expect((await logbook.spotList())[0]).toMatchObject({ name: 'Old field', sessionCount: 1, deletable: false });
    expect(await logbook.weatherChecks(1)).toEqual([]);
    const spot = await logbook.addSpot({ name: 'New' });
    await logbook.startSession({ spotId: spot, mode: 'part107', weather: { wind: 'calm' } });
    expect((await logbook.fieldState()).session!.weather).toHaveLength(1);
  });
});
