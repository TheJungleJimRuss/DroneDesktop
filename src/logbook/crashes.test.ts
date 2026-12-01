import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T12:00:00Z');
const clock = { now: () => now };
const on = (iso: string) => (now = new Date(iso));
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  on('2026-11-30T12:00:00Z');
  const logbook = await openLogbook({ name: `test-crashes-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** An FPV quad, a camera drone, a spot and Charged packs 1-3 that fit the quad. */
async function setup() {
  const logbook = await fresh();
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const cam = await logbook.addAircraft({ name: 'Mavic', kind: 'camera' });
  const spot = await logbook.addSpot({ name: 'Back field' });
  const packs = await logbook.addPacks({ count: 3, fits: [quad] });
  for (const n of packs) await logbook.setPackState(n, 'charged');
  return { logbook, quad, cam, spot, packs };
}

/** Starts a flight, advances the clock five minutes and stops it. Returns the flight id. */
async function fly(logbook: Logbook, aircraftId: number, packId: number, stop: { crash?: boolean; accident?: boolean } = {}) {
  const id = await logbook.startFlight({ aircraftId, packId });
  on(new Date(now.getTime() + 5 * 60_000).toISOString());
  await logbook.stopFlight(stop);
  return id;
}

describe('crash checks', () => {
  it('a crash puts a check on the aircraft and the pack, and repeated crashes add up', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await fly(logbook, quad, packs[0]);
    expect(await logbook.crashMarks(quad, packs[0])).toEqual({ aircraft: 0, pack: 0 });

    await fly(logbook, quad, packs[0], { crash: true });
    await fly(logbook, quad, packs[1], { crash: true });
    expect(await logbook.crashMarks(quad, packs[0])).toEqual({ aircraft: 2, pack: 1 });
    expect(await logbook.crashMarks(quad, packs[2])).toEqual({ aircraft: 2, pack: 0 });
    expect((await logbook.pack(packs[0]))?.crashChecks).toBe(1);
    expect((await logbook.aircraft(quad))?.crashChecks).toBe(2);
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual([
      'aircraft-crash-check',
      'pack-crash-check',
      'pack-crash-check',
    ]);
  });

  it('"Checked, it\'s fine" clears the aircraft, dated on its crashes, and leaves the packs', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await fly(logbook, quad, packs[0], { crash: true });
    await fly(logbook, quad, packs[1], { crash: true });
    await logbook.clearAircraftCrashCheck(quad);
    expect((await logbook.crashMarks(quad, packs[0])).aircraft).toBe(0);
    expect((await logbook.crashMarks(quad, packs[0])).pack).toBe(1);
    // the next crash raises a fresh check of one
    await fly(logbook, quad, packs[2], { crash: true });
    expect((await logbook.crashMarks(quad, packs[2])).aircraft).toBe(1);
  });

  it('"Looks fine" clears the pack, and retiring it hides its check', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await fly(logbook, quad, packs[0], { crash: true });
    await fly(logbook, quad, packs[1], { crash: true });
    await logbook.clearPackCrashCheck(packs[0]);
    expect((await logbook.pack(packs[0]))?.crashChecks).toBe(0);
    expect((await logbook.pack(packs[1]))?.crashChecks).toBe(1);

    await logbook.setPackState(packs[1], 'retired');
    const items = await logbook.needsAttention();
    expect(items.some((i) => i.kind === 'pack-crash-check')).toBe(false);
  });

  it('a retired aircraft never shows a check', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await fly(logbook, quad, packs[0], { crash: true });
    await logbook.setAircraftRetired(quad, true);
    expect((await logbook.needsAttention()).some((i) => i.kind === 'aircraft-crash-check')).toBe(false);
  });
});

describe('reportable accidents', () => {
  it('asks only on Part 107 crashes, with No as the default', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    const noAnswer = await fly(logbook, quad, packs[0], { crash: true });
    const yes = await fly(logbook, quad, packs[1], { crash: true, accident: true });
    const clean = await fly(logbook, quad, packs[2]);
    const flights = await logbook.sessionFlights((await logbook.fieldState()).session!.id);
    const byId = (id: number) => flights.find((f) => f.id === id)!;
    expect(byId(noAnswer).accident).toBe(false);
    expect(byId(yes).accident).toBe(true);
    expect(byId(clean).accident).toBeUndefined();
    expect((await logbook.needsAttention()).filter((i) => i.kind === 'accident')).toHaveLength(1);
  });

  it('a Recreational crash never becomes an accident, even if told so', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    const id = await fly(logbook, quad, packs[0], { crash: true, accident: true });
    expect((await logbook.sessionFlights((await logbook.fieldState()).session!.id)).find((f) => f.id === id)?.accident).toBeUndefined();
    expect((await logbook.needsAttention()).some((i) => i.kind === 'accident')).toBe(false);
    await expect(logbook.setAccidentAnswer(id, true)).rejects.toThrow(/Part 107/);
  });

  it('counts the 10 days from the crash by the injected clock, then turns Overdue', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    await fly(logbook, quad, packs[0], { crash: true, accident: true });
    const accident = async () => (await logbook.needsAttention()).find((i) => i.kind === 'accident');

    expect(await accident()).toMatchObject({ crashedOn: '2026-11-30', reportBy: '2026-12-10', daysLeft: 10, overdue: false, pack: packs[0], aircraft: 'Nazgul' });
    on('2026-12-10T22:00:00Z');
    expect(await accident()).toMatchObject({ daysLeft: 0, overdue: false });
    on('2026-12-12T12:00:00Z');
    expect(await accident()).toMatchObject({ daysLeft: -2, overdue: true });
  });

  it('Mark reported records a date and optional reference and removes the item', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    const id = await fly(logbook, quad, packs[0], { crash: true, accident: true });
    on('2026-12-02T12:00:00Z');
    await expect(logbook.markReported(id, { on: '2026-12-03' })).rejects.toThrow(/later than today/);
    await logbook.markReported(id, { reference: '  DroneZone 123 ' });
    expect((await logbook.needsAttention()).some((i) => i.kind === 'accident')).toBe(false);
    const flights = await logbook.sessionFlights((await logbook.fieldState()).session!.id);
    expect(flights.find((f) => f.id === id)?.reportedOn).toBe('2026-12-02');
  });

  it('the answer is editable: Yes adds an accident, No removes it with its report', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    const id = await fly(logbook, quad, packs[0], { crash: true });
    await expect(logbook.markReported(id)).rejects.toThrow(/not a reportable/);
    await logbook.setAccidentAnswer(id, true);
    expect(await logbook.needsAttention()).toHaveLength(3);
    await logbook.markReported(id);
    await logbook.setAccidentAnswer(id, false);
    await logbook.setAccidentAnswer(id, true);
    // changing the answer back to Yes starts again: it is not reported
    expect((await logbook.needsAttention()).filter((i) => i.kind === 'accident')).toHaveLength(1);
  });
});

describe('needs attention order', () => {
  it('lists accidents (soonest deadline first), aircraft checks, then pack checks', async () => {
    const { logbook, quad, cam, spot, packs } = await setup();
    await logbook.setPackFits(packs[2], [cam]);
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    await fly(logbook, cam, packs[2], { crash: true });
    on('2026-12-01T12:00:00Z');
    await fly(logbook, quad, packs[1], { crash: true, accident: true });
    on('2026-12-02T12:00:00Z');
    await fly(logbook, quad, packs[0], { crash: true, accident: true });

    const items = await logbook.needsAttention();
    expect(items.map((i) => i.kind)).toEqual([
      'accident',
      'accident',
      'aircraft-crash-check',
      'aircraft-crash-check',
      'pack-crash-check',
      'pack-crash-check',
      'pack-crash-check',
    ]);
    expect(items.filter((i) => i.kind === 'accident').map((i) => (i as { pack: number }).pack)).toEqual([packs[1], packs[0]]);
    expect(items.filter((i) => i.kind === 'aircraft-crash-check').map((i) => (i as { name: string }).name)).toEqual(['Mavic', 'Nazgul']);
    expect(items.filter((i) => i.kind === 'pack-crash-check').map((i) => (i as { number: number }).number)).toEqual([...packs]);
  });
});

describe('today view', () => {
  it('splits Charged packs FPV / camera by fits, repeating a pack that fits both', async () => {
    const { logbook, quad, cam, packs } = await setup();
    await logbook.setPackFits(packs[1], [quad, cam]);
    await logbook.setPackFits(packs[2], []);
    const today = await logbook.todayView();
    expect(today.charged.fpv.map((p) => p.number)).toEqual([packs[0], packs[1]]);
    expect(today.charged.camera.map((p) => p.number)).toEqual([packs[1]]);
    expect(today.charged.none.map((p) => p.number)).toEqual([packs[2]]);
    expect(today.used).toEqual([]);
    expect(today.running).toBeUndefined();
  });

  it('puts a pack that fits only a retired aircraft under No aircraft', async () => {
    const { logbook, quad, packs } = await setup();
    await logbook.setAircraftRetired(quad, true);
    const today = await logbook.todayView();
    expect(today.charged.fpv).toEqual([]);
    expect(today.charged.none.map((p) => p.number)).toEqual([...packs]);
  });

  it('lists Used packs and the running session', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    expect((await logbook.todayView()).running).toMatchObject({ spotName: 'Back field', mode: 'recreational', flights: 1, flying: true });
    on('2026-11-30T12:05:00Z');
    await logbook.stopFlight({ crash: true });
    const today = await logbook.todayView();
    expect(today.used).toMatchObject([{ number: packs[0], crashChecks: 1 }]);
    expect(today.running?.flying).toBe(false);
    await logbook.endSession();
    expect((await logbook.todayView()).running).toBeUndefined();
  });
});
