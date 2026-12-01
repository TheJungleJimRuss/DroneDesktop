import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T09:00:00');
const clock = { now: () => now };
/** Moves the clock. */
const at = (hhmm: string, day = '2026-11-30') => (now = new Date(`${day}T${hhmm}:00`));
/** A time on the test day, without moving the clock. */
const t = (hhmm: string, day = '2026-11-30') => new Date(`${day}T${hhmm}:00`);
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  at('09:00');
  const logbook = await openLogbook({ name: `test-flights-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** Two aircraft, a spot and Charged packs 1-3 fitting the quad. */
async function setup() {
  const logbook = await fresh();
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const cam = await logbook.addAircraft({ name: 'Mavic', kind: 'camera' });
  const spot = await logbook.addSpot({ name: 'Back field' });
  const spot2 = await logbook.addSpot({ name: 'Park' });
  const packs = await logbook.addPacks({ count: 3, fits: [quad, cam] });
  for (const n of packs) await logbook.setPackState(n, 'charged');
  return { logbook, quad, cam, spot, spot2, packs };
}

/** Flies one flight of `minutes`, starting at `start` ("HH:MM"). Returns its id. */
async function fly(
  logbook: Logbook,
  start: string,
  minutes: number,
  aircraftId: number,
  packId: number,
  stop: { crash?: boolean; accident?: boolean; note?: string } = {},
  day?: string,
) {
  const startAt = at(start, day);
  const id = await logbook.startFlight({ aircraftId, packId });
  now = new Date(startAt.getTime() + minutes * 60_000);
  await logbook.stopFlight(stop);
  return id;
}

/** A finished session with the given flights ([start, minutes, pack, crash?]) on the quad. */
async function session(
  logbook: Logbook,
  spotId: number,
  quad: number,
  flights: [string, number, number, boolean?][],
  opts: { mode?: 'recreational' | 'part107'; day?: string; preflight?: boolean } = {},
) {
  const start = flights[0]?.[0] ?? '09:00';
  at(start, opts.day);
  const id = await logbook.startSession({ spotId, mode: opts.mode, ...(opts.mode === 'part107' && { authorization: 'LAANC 123', purpose: 'Roof survey' }) });
  const ids: number[] = [];
  for (const [s, m, p, crash] of flights) {
    ids.push(await fly(logbook, s, m, quad, p, { crash }, opts.day));
  }
  if (opts.preflight) await logbook.openPreflight(id);
  await logbook.endSession();
  return { id, flightIds: ids };
}

const packState = async (logbook: Logbook, n: number) => {
  const p = await logbook.pack(n);
  return { cycles: p?.cycles, state: p?.chargeState };
};

describe('the session list', () => {
  it('lists sessions newest first with their marks', async () => {
    const { logbook, quad, spot, spot2, packs } = await setup();
    const a = await session(logbook, spot, quad, [['09:00', 5, packs[0]]], { day: '2026-11-28' });
    const b = await session(logbook, spot2, quad, [['10:00', 4, packs[1], true], ['11:00', 6, packs[2]]]);
    const list = await logbook.sessionList();
    expect(list.map((s) => s.id)).toEqual([b.id, a.id]);
    expect(list[0]).toMatchObject({ spotName: 'Park', flights: 2, seconds: 600, crashes: 1, stopMissed: 0, skippedChecklist: true, running: false, date: '2026-11-30' });
  });

  it('counts a Stop missed flight with no airtime and a running session is not "skipped"', async () => {
    const { logbook, quad, spot, packs } = await setup();
    at('09:00');
    const id = await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    expect((await logbook.sessionList())[0]).toMatchObject({ running: true, skippedChecklist: false, flights: 1, seconds: 0 });
    at('13:00');
    await logbook.closeStale();
    expect((await logbook.sessionList())[0]).toMatchObject({ id, running: false, stopMissed: 1, seconds: 0 });
  });
});

describe('the session page and flight detail', () => {
  it('holds summary numbers, flights oldest first, details, weather and the preflight check', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 10, packs[0], true]], { mode: 'part107' });
    await logbook.addSessionWeather(s.id, { wind: 'light' }, t('09:05'));
    const page = (await logbook.sessionPage(s.id))!;
    expect(page.flights.map((f) => f.id)).toEqual(s.flightIds);
    expect(page.totals).toEqual({ flights: 2, seconds: 900, longestSeconds: 600, crashes: 1, stopMissed: 0 });
    expect(page).toMatchObject({ authorization: 'LAANC 123', purpose: 'Roof survey', mode: 'part107' });
    expect(page.weather).toHaveLength(1);
    expect(page.packs).toEqual([{ key: packs[0], name: `Pack ${packs[0]}`, flights: 2, seconds: 900 }]);
    const detail = (await logbook.flightDetail(s.flightIds[1]))!;
    expect(detail.session.spotName).toBe('Back field');
    expect(detail.isLatest).toBe(true);
    expect((await logbook.flightDetail(s.flightIds[0]))!.isLatest).toBe(false);
    expect(await logbook.sessionPage(9999)).toBeUndefined();
  });
});

describe('editing a flight changes records only', () => {
  it('edits times, aircraft, pack, note and the recorded start state without touching packs', async () => {
    const { logbook, quad, cam, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]]]);
    const before = [await packState(logbook, packs[0]), await packState(logbook, packs[1])];
    at('15:00');
    await logbook.editFlight(s.flightIds[0], {
      startedAt: t('08:50'),
      endedAt: new Date(t('09:30').getTime()),
      aircraftId: cam,
      packId: packs[1],
      note: '  windy  ',
      startedOn: 'used',
    });
    const flight = (await logbook.flightDetail(s.flightIds[0]))!.flight;
    expect(flight).toMatchObject({ aircraft: { id: cam }, pack: { number: packs[1] }, note: 'windy', startedOn: 'used', durationSeconds: 40 * 60 });
    expect([await packState(logbook, packs[0]), await packState(logbook, packs[1])]).toEqual(before);
  });

  it('takes a duration instead of an end time and refuses a bad time', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]]]);
    await logbook.editFlight(s.flightIds[0], { durationSeconds: 90 });
    expect((await logbook.flightDetail(s.flightIds[0]))!.flight.durationSeconds).toBe(90);
    await expect(logbook.editFlight(s.flightIds[0], { endedAt: t('08:00') })).rejects.toThrow('before it started');
    await expect(logbook.editFlight(s.flightIds[0], { endedAt: t('23:00') })).rejects.toThrow('later than now');
    await expect(logbook.editFlight(s.flightIds[0], { endedAt: t('09:30'), durationSeconds: 5 })).rejects.toThrow('not both');
    await expect(logbook.editFlight(s.flightIds[0], { packId: 99 })).rejects.toThrow('pack was not found');
  });

  it('refuses to edit or delete the running flight', async () => {
    const { logbook, quad, spot, packs } = await setup();
    await logbook.startSession({ spotId: spot });
    const id = await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    await expect(logbook.editFlight(id, { note: 'x' })).rejects.toThrow('Stop the running flight');
    await expect(logbook.deleteFlight(id)).rejects.toThrow('Stop the running flight');
  });

  it('keeps pack notes and flags, cycles and charge states through edit, add and delete', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]]]);
    at('15:00');
    await logbook.addPackNote(packs[0], { kind: 'puffed' });
    const before = await logbook.pack(packs[0]);
    const extra = await logbook.addFlight({ sessionId: s.id, aircraftId: quad, packId: packs[0], startedAt: t('09:30'), durationSeconds: 300, crash: true });
    await logbook.editFlight(s.flightIds[0], { packId: packs[1], note: 'moved' });
    await logbook.editFlight(extra, { crash: false });
    await logbook.deleteFlight(extra);
    const after = await logbook.pack(packs[0]);
    expect(after?.flag).toBe('puffed');
    expect(after?.cycles).toBe(before?.cycles);
    expect(after?.chargeState).toBe(before?.chargeState);
    expect((await logbook.packNotes(packs[0])).map((n) => n.kind)).toEqual(['puffed']);
  });
});

describe('Stop missed flights are fixed with an end time or a duration', () => {
  async function missed() {
    const ctx = await setup();
    at('09:00');
    const id = await ctx.logbook.startSession({ spotId: ctx.spot });
    const flightId = await ctx.logbook.startFlight({ aircraftId: ctx.quad, packId: ctx.packs[0] });
    at('14:00');
    await ctx.logbook.closeStale();
    return { ...ctx, id, flightId };
  }

  it('gives it airtime, clears the mark, takes a crash flag and note, and leaves the pack Used', async () => {
    const { logbook, flightId, id, packs } = await missed();
    await logbook.fixStopMissed(flightId, { durationSeconds: 420, crash: true, note: 'tree' });
    const flight = (await logbook.flightDetail(flightId))!.flight;
    expect(flight).toMatchObject({ stopMissed: false, durationSeconds: 420, crash: true, note: 'tree' });
    expect((await logbook.sessionPage(id))!.totals).toMatchObject({ seconds: 420, stopMissed: 0 });
    expect((await logbook.pack(packs[0]))?.chargeState).toBe('used');
  });

  it('needs an end time or duration, and only works on a Stop missed flight', async () => {
    const { logbook, flightId, quad, packs, spot } = await missed();
    await expect(logbook.fixStopMissed(flightId, { note: 'x' })).rejects.toThrow('end time or a duration');
    const s = await session(logbook, spot, quad, [['15:00', 5, packs[1]]]);
    await expect(logbook.fixStopMissed(s.flightIds[0], { durationSeconds: 5 })).rejects.toThrow('not Stop missed');
  });

  it('can be edited (note only) without ending it', async () => {
    const { logbook, flightId } = await missed();
    await logbook.editFlight(flightId, { note: 'still unsure' });
    expect((await logbook.flightDetail(flightId))!.flight).toMatchObject({ stopMissed: true, note: 'still unsure' });
  });
});

describe('adding a flight', () => {
  it('joins a past session with an end time or a duration, never touching packs', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]]]);
    const before = await packState(logbook, packs[1]);
    const a = await logbook.addFlight({ sessionId: s.id, aircraftId: quad, packId: packs[1], startedAt: t('08:00'), endedAt: t('08:20'), note: ' forgot ' });
    const b = await logbook.addFlight({ sessionId: s.id, aircraftId: quad, packId: packs[1], startedAt: t('08:30'), durationSeconds: 120 });
    const page = (await logbook.sessionPage(s.id))!;
    expect(page.flights.map((f) => f.id)).toEqual([a, b, s.flightIds[0]]);
    expect(page.flights[0]).toMatchObject({ durationSeconds: 1200, note: 'forgot', startedOn: 'charged' });
    expect(await packState(logbook, packs[1])).toEqual(before);
  });

  it('works during a running session and needs an end or duration', async () => {
    const { logbook, quad, spot, packs } = await setup();
    at('10:00');
    const id = await logbook.startSession({ spotId: spot });
    await expect(logbook.addFlight({ sessionId: id, aircraftId: quad, packId: packs[0], startedAt: t('09:00') })).rejects.toThrow('end time or a duration');
    await logbook.addFlight({ sessionId: id, aircraftId: quad, packId: packs[0], startedAt: t('09:00'), durationSeconds: 60 });
    expect((await logbook.fieldState()).flights).toHaveLength(1);
    await expect(logbook.addFlight({ sessionId: id, aircraftId: quad, packId: packs[0], startedAt: t('11:00'), durationSeconds: 60 })).rejects.toThrow('later than now');
  });
});

describe('crash edits raise checks only for the latest flight', () => {
  /** Two flights of the quad, 09:00 then 10:00, on the same pack unless told otherwise. */
  async function two(mode: 'recreational' | 'part107' = 'recreational', samePack = true) {
    const ctx = await setup();
    const s = await session(ctx.logbook, ctx.spot, ctx.quad, [['09:00', 5, ctx.packs[0]], ['10:00', 5, ctx.packs[samePack ? 0 : 1]]], { mode });
    return { ...ctx, s, older: s.flightIds[0], newer: s.flightIds[1] };
  }
  const marks = (l: Logbook, quad: number, pack: number) => l.crashMarks(quad, pack);

  it('a crash added to the latest flight raises the aircraft and pack checks', async () => {
    const { logbook, quad, packs, newer } = await two();
    await logbook.editFlight(newer, { crash: true });
    expect(await marks(logbook, quad, packs[0])).toEqual({ aircraft: 1, pack: 1 });
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['aircraft-crash-check', 'pack-crash-check']);
  });

  it('a crash added to an older flight raises nothing on aircraft or pack', async () => {
    const { logbook, quad, packs, older } = await two();
    await logbook.editFlight(older, { crash: true });
    expect(await marks(logbook, quad, packs[0])).toEqual({ aircraft: 0, pack: 0 });
    expect(await logbook.needsAttention()).toEqual([]);
    expect((await logbook.flightDetail(older))!.flight.crash).toBe(true);
  });

  it('is judged per aircraft and per pack: older for the aircraft but latest for its pack raises the pack check only', async () => {
    const { logbook, quad, packs, older } = await two('recreational', false);
    // pack 1 was only ever flown on the older flight, so it is that pack's latest flight
    await logbook.editFlight(older, { crash: true });
    expect(await marks(logbook, quad, packs[0])).toEqual({ aircraft: 0, pack: 1 });
    const ctx = await setup();
    const s = await session(ctx.logbook, ctx.spot, ctx.quad, [['09:00', 5, ctx.packs[0]], ['10:00', 5, ctx.packs[0]]]);
    await ctx.logbook.editFlight(s.flightIds[0], { crash: true, packId: ctx.packs[2] });
    // moved to a pack with no other flight: latest for the pack, older for the aircraft
    expect(await ctx.logbook.crashMarks(ctx.quad, ctx.packs[2])).toEqual({ aircraft: 0, pack: 1 });
  });

  it('asks the Part 107 question for a latest-flight crash (default No) and not for an older one', async () => {
    const { logbook, older, newer } = await two('part107');
    await logbook.editFlight(older, { crash: true });
    await logbook.editFlight(newer, { crash: true });
    expect((await logbook.flightDetail(older))!.flight.accident).toBeUndefined();
    expect((await logbook.flightDetail(newer))!.flight.accident).toBe(false);
    await logbook.editFlight(newer, { accident: true });
    expect((await logbook.needsAttention()).some((i) => i.kind === 'accident')).toBe(true);
  });

  it('removing a crash clears its open checks and an unreported accident', async () => {
    const { logbook, quad, packs, newer } = await two('part107');
    await logbook.editFlight(newer, { crash: true, accident: true });
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['accident', 'aircraft-crash-check', 'pack-crash-check']);
    await logbook.editFlight(newer, { crash: false });
    expect(await logbook.needsAttention()).toEqual([]);
    expect(await marks(logbook, quad, packs[0])).toEqual({ aircraft: 0, pack: 0 });
    const flight = (await logbook.flightDetail(newer))!.flight;
    expect(flight.accident).toBeUndefined();
    expect(flight.reportedOn).toBeUndefined();
  });

  it('removing a crash drops its report date too, and a cleared check does not come back with a later crash edit', async () => {
    const { logbook, quad, newer } = await two('part107');
    await logbook.editFlight(newer, { crash: true, accident: true });
    await logbook.markReported(newer, { on: '2026-11-30' });
    await logbook.clearAircraftCrashCheck(quad);
    await logbook.editFlight(newer, { note: 'edited only' });
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['pack-crash-check']);
    await logbook.editFlight(newer, { crash: false });
    expect((await logbook.flightDetail(newer))!.flight.reportedOn).toBeUndefined();
  });

  it('a crash that exists keeps its checks when only its times change', async () => {
    const { logbook, quad, packs, newer } = await two();
    await logbook.editFlight(newer, { crash: true });
    await logbook.editFlight(newer, { startedAt: t('07:00'), endedAt: t('07:30') });
    expect(await marks(logbook, quad, packs[0])).toEqual({ aircraft: 1, pack: 1 });
  });

  it('adding a crashed flight follows the same rule', async () => {
    const { logbook, quad, packs, s } = await two();
    await logbook.addFlight({ sessionId: s.id, aircraftId: quad, packId: packs[2], startedAt: t('08:00'), durationSeconds: 60, crash: true });
    expect(await marks(logbook, quad, packs[2])).toEqual({ aircraft: 0, pack: 1 });
    await logbook.addFlight({ sessionId: s.id, aircraftId: quad, packId: packs[2], startedAt: t('08:30'), durationSeconds: 60, crash: false });
    const latest = await logbook.addFlight({ sessionId: s.id, aircraftId: quad, packId: packs[2], startedAt: t('08:45'), durationSeconds: 60, crash: true });
    expect(latest).toBeGreaterThan(0);
    expect(await marks(logbook, quad, packs[2])).toEqual({ aircraft: 0, pack: 2 });
  });

  it('fixing a Stop missed flight with a crash raises checks only if it is the latest', async () => {
    const { logbook, quad, spot, packs } = await setup();
    at('09:00');
    await logbook.startSession({ spotId: spot });
    const missedId = await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    at('14:00');
    await logbook.closeStale();
    await session(logbook, spot, quad, [['15:00', 5, packs[0]]]);
    await logbook.fixStopMissed(missedId, { durationSeconds: 60, crash: true });
    expect(await marks(logbook, quad, packs[0])).toEqual({ aircraft: 0, pack: 0 });
  });
});

describe('editing a session', () => {
  it('changes the spot, mode and Part 107 details, and fills weather in afterwards', async () => {
    const { logbook, quad, spot, spot2, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]]]);
    await logbook.editSession(s.id, { spotId: spot2, mode: 'part107', authorization: ' LAANC 9 ', purpose: 'Client' });
    expect(await logbook.sessionPage(s.id)).toMatchObject({ mode: 'part107', authorization: 'LAANC 9', purpose: 'Client', spot: { id: spot2 } });
    const w = await logbook.addSessionWeather(s.id, { wind: 'calm', clouds: 'clear' }, t('09:02'));
    await logbook.editWeatherCheck(w, { wind: 'strong', gusty: true }, t('09:03'));
    const [check] = (await logbook.sessionPage(s.id))!.weather;
    expect(check).toMatchObject({ wind: 'strong', gusty: true });
    expect(check.clouds).toBeUndefined();
    expect(check.at).toBe(t('09:03').toISOString());
    await expect(logbook.editWeatherCheck(w, {})).rejects.toThrow('Pick at least one');
    await logbook.deleteWeatherCheck(w);
    expect((await logbook.sessionPage(s.id))!.weather).toEqual([]);
    await expect(logbook.editSession(s.id, { spotId: 999 })).rejects.toThrow('spot was not found');
  });

  it('leaving Part 107 drops its details and the accident answers', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]]], { mode: 'part107' });
    await logbook.editFlight(s.flightIds[0], { crash: true, accident: true });
    await logbook.editSession(s.id, { mode: 'recreational' });
    const page = (await logbook.sessionPage(s.id))!;
    expect(page.authorization).toBeUndefined();
    expect(page.flights[0].accident).toBeUndefined();
    expect((await logbook.needsAttention()).some((i) => i.kind === 'accident')).toBe(false);
  });
});

describe('merging sessions', () => {
  async function pair(secondMode: 'recreational' | 'part107' = 'recreational') {
    const ctx = await setup();
    const first = await session(ctx.logbook, ctx.spot, ctx.quad, [['09:00', 5, ctx.packs[0]]]);
    await ctx.logbook.addSessionWeather(first.id, { wind: 'calm' }, t('09:01'));
    const second = await session(ctx.logbook, ctx.spot2, ctx.quad, [['13:00', 7, ctx.packs[1]]], { mode: secondMode, preflight: true });
    await ctx.logbook.addSessionWeather(second.id, { wind: 'strong' }, t('13:01'));
    return { ...ctx, first, second };
  }

  it('keeps the earlier session, moves flights and weather, and says what is dropped', async () => {
    const { logbook, first, second } = await pair('part107');
    const preview = await logbook.mergePreview(second.id, first.id);
    expect(preview).toMatchObject({ keepId: first.id, dropId: second.id, flights: 1, weatherChecks: 1 });
    expect(preview.dropped).toEqual(['Spot: Park', 'Mode: Part 107', 'Authorization: LAANC 123', 'Purpose: Roof survey', 'Preflight check (0 of 12 ticked)']);
    const done = await logbook.mergeSessions(second.id, first.id);
    expect(done).toEqual(preview);
    const page = (await logbook.sessionPage(first.id))!;
    expect(page).toMatchObject({ mode: 'recreational', spot: { name: 'Back field' } });
    expect(page.preflight).toBeUndefined();
    expect(page.flights).toHaveLength(2);
    expect(page.weather.map((w) => w.wind)).toEqual(['calm', 'strong']);
    expect(page.endedAt).toBe(t('13:07').toISOString());
    expect(await logbook.sessionPage(second.id)).toBeUndefined();
    expect((await logbook.sessionList()).map((s) => s.id)).toEqual([first.id]);
  });

  it('drops nothing to tell when the sessions match, and leaves packs alone', async () => {
    const ctx = await setup();
    const first = await session(ctx.logbook, ctx.spot, ctx.quad, [['09:00', 5, ctx.packs[0]]]);
    const second = await session(ctx.logbook, ctx.spot, ctx.quad, [['13:00', 5, ctx.packs[1]]]);
    const before = [await packState(ctx.logbook, ctx.packs[0]), await packState(ctx.logbook, ctx.packs[1])];
    expect((await ctx.logbook.mergeSessions(first.id, second.id)).dropped).toEqual([]);
    expect([await packState(ctx.logbook, ctx.packs[0]), await packState(ctx.logbook, ctx.packs[1])]).toEqual(before);
  });

  it('refuses different days, a running session and the same session twice', async () => {
    const ctx = await setup();
    const old = await session(ctx.logbook, ctx.spot, ctx.quad, [['09:00', 5, ctx.packs[0]]], { day: '2026-11-28' });
    const today = await session(ctx.logbook, ctx.spot, ctx.quad, [['09:00', 5, ctx.packs[1]]]);
    await expect(ctx.logbook.mergeSessions(old.id, today.id)).rejects.toThrow('same day');
    await expect(ctx.logbook.mergeSessions(today.id, today.id)).rejects.toThrow('two different');
    at('15:00');
    const running = await ctx.logbook.startSession({ spotId: ctx.spot });
    await expect(ctx.logbook.mergeSessions(today.id, running)).rejects.toThrow('running');
  });

  it('lists the same-day sessions a page can merge with', async () => {
    const { logbook, first, second } = await pair();
    expect((await logbook.sessionPage(first.id))!.mergeWith.map((s) => s.id)).toEqual([second.id]);
  });
});

describe('splitting a session', () => {
  it('moves the chosen flight and later ones to a new session with the same spot and mode', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 5, packs[1]], ['11:00', 5, packs[2]]], { mode: 'part107', preflight: true });
    await logbook.addSessionWeather(s.id, { wind: 'calm' }, t('09:01'));
    await logbook.addSessionWeather(s.id, { wind: 'strong' }, t('10:30'));
    const id = await logbook.splitSession(s.id, s.flightIds[1]);
    const first = (await logbook.sessionPage(s.id))!;
    const second = (await logbook.sessionPage(id))!;
    expect(first.flights.map((f) => f.id)).toEqual([s.flightIds[0]]);
    expect(second.flights.map((f) => f.id)).toEqual([s.flightIds[1], s.flightIds[2]]);
    expect(first.preflight).toBeDefined();
    expect(first.authorization).toBe('LAANC 123');
    expect(second.preflight).toBeUndefined();
    expect(second.authorization).toBeUndefined();
    expect(second).toMatchObject({ mode: 'part107', spot: { id: spot }, startedAt: t('10:00').toISOString() });
    expect(first.endedAt).toBe(t('09:05').toISOString());
    expect(second.endedAt).toBe(t('11:05').toISOString());
    expect(first.weather.map((w) => w.wind)).toEqual(['calm']);
    expect(second.weather.map((w) => w.wind)).toEqual(['strong']);
  });

  it('slots the new session between its neighbours so the newest session is still the running one', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const a = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 5, packs[1]]], { day: '2026-11-29' });
    const b = await session(logbook, spot, quad, [['09:00', 5, packs[2]]]);
    const id = await logbook.splitSession(a.id, a.flightIds[1]);
    expect(id).toBeGreaterThan(a.id);
    expect(id).toBeLessThan(b.id);
    at('12:00');
    const running = await logbook.startSession({ spotId: spot });
    expect((await logbook.fieldState()).session?.id).toBe(running);
    expect((await logbook.sessionList()).map((s) => s.id)).toEqual([running, b.id, id, a.id]);
    await logbook.endSession();
    expect((await logbook.pendingSummary())?.sessionId).toBe(running);
  });

  it('survives a backup and restore, fractional session id included', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const a = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 5, packs[1]]], { day: '2026-11-29' });
    await session(logbook, spot, quad, [['09:00', 5, packs[2]]]);
    const id = await logbook.splitSession(a.id, a.flightIds[1]);
    const text = (await logbook.createBackup()).text;
    const other = await fresh();
    await other.restoreBackup(text);
    expect((await other.sessionList()).map((s) => s.id)).toEqual([2, id, a.id]);
    expect((await other.sessionPage(id))!.flights).toHaveLength(1);
  });

  it('refuses the first flight, a foreign flight and a running session', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const a = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 5, packs[1]]]);
    await expect(logbook.splitSession(a.id, a.flightIds[0])).rejects.toThrow('after the first');
    await expect(logbook.splitSession(a.id, 9999)).rejects.toThrow('not in this session');
    at('13:00');
    const running = await logbook.startSession({ spotId: spot });
    await expect(logbook.splitSession(running, 1)).rejects.toThrow('running');
  });

  it('leaves packs and crash checks as they are', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 5, packs[1], true]]);
    const before = [await packState(logbook, packs[0]), await packState(logbook, packs[1]), await logbook.crashMarks(quad, packs[1])];
    await logbook.splitSession(s.id, s.flightIds[1]);
    expect([await packState(logbook, packs[0]), await packState(logbook, packs[1]), await logbook.crashMarks(quad, packs[1])]).toEqual(before);
  });
});

describe('deleting', () => {
  it('deletes a flight, recomputing totals and clearing its crash check, but never pack states', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const s = await session(logbook, spot, quad, [['09:00', 5, packs[0]], ['10:00', 5, packs[1], true]]);
    const before = await packState(logbook, packs[1]);
    await logbook.deleteFlight(s.flightIds[1]);
    expect((await logbook.sessionPage(s.id))!.totals).toMatchObject({ flights: 1, seconds: 300, crashes: 0 });
    expect(await logbook.crashMarks(quad, packs[1])).toEqual({ aircraft: 0, pack: 0 });
    expect(await packState(logbook, packs[1])).toEqual(before);
    await expect(logbook.deleteFlight(s.flightIds[1])).rejects.toThrow('not found');
  });

  it('deletes an ended session with its flights, weather and preflight check; refuses a running one', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const keep = await session(logbook, spot, quad, [['09:00', 5, packs[0]]]);
    const s = await session(logbook, spot, quad, [['13:00', 5, packs[1], true]], { preflight: true });
    await logbook.addSessionWeather(s.id, { wind: 'calm' }, t('13:01'));
    await logbook.deleteSession(s.id);
    expect(await logbook.sessionPage(s.id)).toBeUndefined();
    expect((await logbook.sessionList()).map((x) => x.id)).toEqual([keep.id]);
    expect(await logbook.crashMarks(quad, packs[1])).toEqual({ aircraft: 0, pack: 0 });
    expect(await logbook.weatherChecks(s.id)).toEqual([]);
    at('16:00');
    const running = await logbook.startSession({ spotId: spot });
    await expect(logbook.deleteSession(running)).rejects.toThrow('running');
  });
});

describe('deleting a crashed flight keeps its repair entry', () => {
  it('unlinks maintenance entries from a deleted flight or session, keeping the entries', async () => {
    const { logbook, quad, spot, packs } = await setup();
    const { id: sessionId, flightIds } = await session(logbook, spot, quad, [['09:00', 5, packs[0], true], ['09:10', 5, packs[1], true]]);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-30', kind: 'repair', note: 'Arm', flightId: flightIds[0] });
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-30', kind: 'repair', note: 'Props', flightId: flightIds[1] });

    await logbook.deleteFlight(flightIds[0]);
    let entries = (await logbook.aircraftHistory(quad))!.timeline.flatMap((t) => (t.type === 'entry' ? [t.entry] : []));
    expect(entries.map((e) => [e.note, e.flightId])).toEqual(expect.arrayContaining([['Arm', undefined], ['Props', flightIds[1]]]));

    await logbook.deleteSession(sessionId);
    entries = (await logbook.aircraftHistory(quad))!.timeline.flatMap((t) => (t.type === 'entry' ? [t.entry] : []));
    expect(entries.map((e) => e.flightId)).toEqual([undefined, undefined]);
  });
});
