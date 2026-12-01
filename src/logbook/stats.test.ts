import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { filterIsOn, openLogbook, type FlightFilter, type Logbook } from './index';

let now = new Date('2026-11-30T09:00:00');
const clock = { now: () => now };
const at = (hhmm: string, day: string) => (now = new Date(`${day}T${hhmm}:00`));
let opened: Logbook[] = [];
let dbCount = 0;

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/**
 * The fixture logbook. Days (2026): Sat Nov 14, Mon Nov 16, Wed Nov 25, Sat Nov 28.
 *  Nov 14 Back field, rec:   Nazgul pack1 07:00 10m (morning, Sat); Mavic pack3 12:00 20m crash "lost video" (midday, Sat)
 *  Nov 16 Park, part107:     Nazgul pack1 17:00 5m (evening, Mon), weather wind strong+gusty; Nazgul pack2 21:00 8m crash (night)
 *  Nov 25 Back field, rec:   Nazgul pack2 06:00 12m; Nazgul pack2 10:00 missed Stop (no weather) "forgot Stop"
 *  Nov 28 Park, rec:         Mavic pack3 15:00 30m; weather clear + mild
 */
async function fixture() {
  now = new Date('2026-11-01T09:00:00');
  const logbook = await openLogbook({ name: `test-stats-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const cam = await logbook.addAircraft({ name: 'Mavic', kind: 'camera' });
  const back = await logbook.addSpot({ name: 'Back field' });
  const park = await logbook.addSpot({ name: 'Park' });
  await logbook.addPacks({ count: 3, fits: [quad, cam] });
  const charge = async () => {
    for (const n of [1, 2, 3]) await logbook.setPackState(n, 'charged');
  };

  const run = async (
    day: string,
    spotId: number,
    mode: 'recreational' | 'part107',
    flights: { start: string; minutes: number; aircraft: number; pack: number; crash?: boolean; note?: string; missed?: boolean }[],
    weather?: Parameters<Logbook['startSession']>[0]['weather'],
  ) => {
    at('06:00', day);
    await charge();
    await logbook.startSession({ spotId, mode, ...(weather && { weather }), ...(mode === 'part107' && { authorization: 'LAANC', purpose: 'Survey' }) });
    for (const f of flights) {
      at(f.start, day);
      const id = await logbook.startFlight({ aircraftId: f.aircraft, packId: f.pack });
      if (f.missed) {
        at('23:00', day);
        await logbook.closeStale();
        if (f.note) await logbook.editFlight(id, { note: f.note });
        continue;
      }
      now = new Date(new Date(`${day}T${f.start}:00`).getTime() + f.minutes * 60_000);
      await logbook.stopFlight({ ...(f.crash && { crash: true }), ...(f.note && { note: f.note }) });
    }
    at('23:30', day);
    if (await logbook.fieldState().then((s) => s.session)) await logbook.endSession();
  };

  await run('2026-11-14', back, 'recreational', [
    { start: '07:00', minutes: 10, aircraft: quad, pack: 1 },
    { start: '12:00', minutes: 20, aircraft: cam, pack: 3, crash: true, note: 'lost video' },
  ]);
  await run(
    '2026-11-16',
    park,
    'part107',
    [
      { start: '17:00', minutes: 5, aircraft: quad, pack: 1 },
      { start: '21:00', minutes: 8, aircraft: quad, pack: 2, crash: true },
    ],
    { wind: 'strong', gusty: true },
  );
  await run('2026-11-25', back, 'recreational', [
    { start: '06:00', minutes: 12, aircraft: quad, pack: 2 },
    { start: '10:00', minutes: 0, aircraft: quad, pack: 2, missed: true, note: 'forgot Stop' },
  ]);
  await run('2026-11-28', park, 'recreational', [{ start: '15:00', minutes: 30, aircraft: cam, pack: 3 }], { clouds: 'clear', temperature: 'mild' });
  at('09:00', '2026-11-30');
  return { logbook, quad, cam, back, park };
}

/** The (aircraft, minutes) of every matching flight, newest first. */
async function find(logbook: Logbook, filter: FlightFilter): Promise<string[]> {
  const flights = await logbook.flightsMatching(filter);
  return flights.map((f) => `${f.date} ${f.aircraftName} ${Math.round(f.durationSeconds / 60)}`);
}

describe('flightsMatching', () => {
  it('returns every flight newest first with no filter, Stop missed at zero airtime', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, {})).toEqual([
      '2026-11-28 Mavic 30',
      '2026-11-25 Nazgul 0',
      '2026-11-25 Nazgul 12',
      '2026-11-16 Nazgul 8',
      '2026-11-16 Nazgul 5',
      '2026-11-14 Mavic 20',
      '2026-11-14 Nazgul 10',
    ]);
    const missed = (await logbook.flightsMatching({})).find((f) => f.stopMissed)!;
    expect(missed).toMatchObject({ durationSeconds: 0, spotName: 'Back field', mode: 'recreational', note: 'forgot Stop' });
  });

  it('filters by date range (inclusive, local days)', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { from: '2026-11-16', to: '2026-11-25' })).toHaveLength(4);
    expect(await find(logbook, { from: '2026-11-26' })).toEqual(['2026-11-28 Mavic 30']);
    expect(await find(logbook, { to: '2026-11-14' })).toHaveLength(2);
  });

  it('filters by mode', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { mode: 'part107' })).toEqual(['2026-11-16 Nazgul 8', '2026-11-16 Nazgul 5']);
  });

  it('filters by aircraft and aircraft kind', async () => {
    const { logbook, cam } = await fixture();
    expect(await find(logbook, { aircraftId: cam })).toEqual(['2026-11-28 Mavic 30', '2026-11-14 Mavic 20']);
    expect(await find(logbook, { kind: 'camera' })).toHaveLength(2);
    expect(await find(logbook, { kind: 'fpv' })).toHaveLength(5);
  });

  it('filters by pack and spot', async () => {
    const { logbook, park } = await fixture();
    expect(await find(logbook, { packId: 3 })).toHaveLength(2);
    expect(await find(logbook, { packId: 2 })).toHaveLength(3);
    expect(await find(logbook, { spotId: park })).toHaveLength(3);
  });

  it('filters crashes only and Stop missed only', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { crashesOnly: true })).toEqual(['2026-11-16 Nazgul 8', '2026-11-14 Mavic 20']);
    expect(await find(logbook, { stopMissedOnly: true })).toEqual(['2026-11-25 Nazgul 0']);
  });

  it('filters by weather picks; sessions without weather never match', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { weather: { wind: 'strong' } })).toEqual(['2026-11-16 Nazgul 8', '2026-11-16 Nazgul 5']);
    expect(await find(logbook, { weather: { gusty: true } })).toHaveLength(2);
    expect(await find(logbook, { weather: { clouds: 'clear', temperature: 'mild' } })).toEqual(['2026-11-28 Mavic 30']);
    expect(await find(logbook, { weather: { wind: 'calm' } })).toEqual([]);
    // two picks that live in different sessions match nothing
    expect(await find(logbook, { weather: { wind: 'strong', clouds: 'clear' } })).toEqual([]);
  });

  it('filters by time of day: Morning 5-11, Midday 11-16, Evening 16-20, Night 20-5', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { timeOfDay: 'morning' })).toEqual(['2026-11-25 Nazgul 0', '2026-11-25 Nazgul 12', '2026-11-14 Nazgul 10']);
    expect(await find(logbook, { timeOfDay: 'midday' })).toEqual(['2026-11-28 Mavic 30', '2026-11-14 Mavic 20']);
    expect(await find(logbook, { timeOfDay: 'evening' })).toEqual(['2026-11-16 Nazgul 5']);
    expect(await find(logbook, { timeOfDay: 'night' })).toEqual(['2026-11-16 Nazgul 8']);
  });

  it('filters by length shorter or longer than N minutes (a Stop missed flight is 0, a running flight has none)', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { shorterThanMinutes: 8 })).toEqual(['2026-11-25 Nazgul 0', '2026-11-16 Nazgul 5']);
    expect(await find(logbook, { longerThanMinutes: 12 })).toEqual(['2026-11-28 Mavic 30', '2026-11-14 Mavic 20']);
    expect(await find(logbook, { longerThanMinutes: 8, shorterThanMinutes: 20 })).toEqual(['2026-11-25 Nazgul 12', '2026-11-14 Nazgul 10']);
  });

  it('filters weekday or weekend', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { dayType: 'weekend' })).toEqual(['2026-11-28 Mavic 30', '2026-11-14 Mavic 20', '2026-11-14 Nazgul 10']);
    expect(await find(logbook, { dayType: 'weekday' })).toHaveLength(4);
  });

  it('searches spot names and Stop notes, ignoring case', async () => {
    const { logbook } = await fixture();
    expect(await find(logbook, { text: 'PARK' })).toHaveLength(3);
    expect(await find(logbook, { text: 'lost video' })).toEqual(['2026-11-14 Mavic 20']);
    expect(await find(logbook, { text: 'forgot' })).toEqual(['2026-11-25 Nazgul 0']);
    expect(await find(logbook, { text: '  ' })).toHaveLength(7);
  });

  it('combines dimensions with AND and leaves a running flight out', async () => {
    const { logbook, quad } = await fixture();
    expect(await find(logbook, { aircraftId: quad, crashesOnly: true, mode: 'part107' })).toEqual(['2026-11-16 Nazgul 8']);
    at('09:00', '2026-11-30');
    await logbook.startSession({ spotId: (await logbook.spots())[0].id });
    await logbook.setPackState(1, 'charged');
    await logbook.startFlight({ aircraftId: quad, packId: 1 });
    expect(await logbook.flightsMatching({})).toHaveLength(7);
  });

  it('knows when a filter is on', () => {
    expect(filterIsOn({})).toBe(false);
    expect(filterIsOn({ text: '  ' })).toBe(false);
    expect(filterIsOn({ weather: {} })).toBe(false);
    expect(filterIsOn({ crashesOnly: false })).toBe(false);
    expect(filterIsOn({ crashesOnly: true })).toBe(true);
    expect(filterIsOn({ weather: { gusty: true } })).toBe(true);
  });
});

describe('stats', () => {
  it('computes the headline numbers, split by kind and by mode', async () => {
    const { logbook } = await fixture();
    const stats = await logbook.stats({});
    // 7 flights; airtime 10+20+5+8+12+0+30 = 85 min; 4 sessions on 4 days; 2 crashes; 6 timed flights
    expect(stats.total).toEqual({ flights: 7, seconds: 85 * 60, sessions: 4, flyingDays: 4, crashes: 2, averageSeconds: Math.round((85 * 60) / 6), longestSeconds: 30 * 60 });
    expect(stats.byKind.fpv).toMatchObject({ flights: 5, seconds: 35 * 60, crashes: 1, sessions: 3, flyingDays: 3, longestSeconds: 12 * 60 });
    expect(stats.byKind.camera).toMatchObject({ flights: 2, seconds: 50 * 60, crashes: 1, sessions: 2, flyingDays: 2, averageSeconds: 25 * 60 });
    expect(stats.byMode.part107).toMatchObject({ flights: 2, seconds: 13 * 60, sessions: 1, flyingDays: 1, crashes: 1 });
    expect(stats.byMode.recreational).toMatchObject({ flights: 5, seconds: 72 * 60, sessions: 3 });
    expect(stats.stopMissed).toBe(1);
  });

  it('ranks aircraft, packs and spots by airtime, with crash rates per aircraft', async () => {
    const { logbook, quad, cam, park } = await fixture();
    const stats = await logbook.stats({});
    expect(stats.aircraft.map((r) => [r.name, r.flights, r.seconds, r.crashes, r.crashesPer10])).toEqual([
      ['Mavic', 2, 50 * 60, 1, 5],
      ['Nazgul', 5, 35 * 60, 1, 2],
    ]);
    expect(stats.aircraft.map((r) => r.key)).toEqual([cam, quad]);
    expect(stats.packs.map((r) => [r.key, r.name, r.flights, r.seconds, r.crashes])).toEqual([
      [3, 'Pack 3', 2, 50 * 60, 1],
      [2, 'Pack 2', 3, 20 * 60, 1],
      [1, 'Pack 1', 2, 15 * 60, 0],
    ]);
    expect(stats.spots.map((r) => [r.key, r.name, r.flights, r.seconds, r.crashes])).toEqual([
      [park, 'Park', 3, 43 * 60, 1],
      [expect.any(Number), 'Back field', 4, 42 * 60, 1],
    ]);
    expect(stats.crashesPer10).toBeCloseTo((2 / 7) * 10, 5);
  });

  it('draws airtime per week (Monday starts) and per month, with empty buckets in between', async () => {
    const { logbook } = await fixture();
    const weeks = await logbook.stats({}, 'week');
    expect(weeks.chart.grain).toBe('week');
    expect(weeks.chart.buckets.map((b) => [b.start, b.seconds / 60])).toEqual([
      ['2026-11-09', 30], // Nov 14
      ['2026-11-16', 13], // Nov 16
      ['2026-11-23', 12 + 30], // Nov 25 and Nov 28
    ]);
    const months = await logbook.stats({}, 'month');
    expect(months.chart.buckets.map((b) => [b.start, b.seconds / 60])).toEqual([['2026-11-01', 85]]);
    // a gap week appears with zero airtime
    const gap = await logbook.stats({ from: '2026-11-14', to: '2026-11-28', mode: 'recreational', timeOfDay: 'midday' }, 'week');
    expect(gap.chart.buckets.map((b) => [b.start, b.seconds / 60])).toEqual([
      ['2026-11-09', 20],
      ['2026-11-16', 0],
      ['2026-11-23', 30],
    ]);
  });

  it('follows the filter and answers an empty logbook', async () => {
    const { logbook } = await fixture();
    const stats = await logbook.stats({ mode: 'part107' });
    expect(stats.total).toMatchObject({ flights: 2, seconds: 13 * 60, crashes: 1 });
    expect(stats.byKind.camera.flights).toBe(0);
    expect(stats.byKind.camera.averageSeconds).toBe(0);
    expect(stats.stopMissed).toBe(0);
    const none = await logbook.stats({ text: 'nothing like it' });
    expect(none.total.flights).toBe(0);
    expect(none.chart.buckets).toEqual([]);
    expect(none.crashesPer10).toBe(0);
    expect(none.aircraft).toEqual([]);
  });
});
