import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

// Local-time clock: the day rule is the pilot's local calendar day.
let now = new Date(2026, 10, 30, 9, 0);
const clock = { now: () => now };
const at = (h: number, m = 0, day = 30) => (now = new Date(2026, 10, day, h, m));
let opened: Logbook[] = [];
let n = 0;

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function setup() {
  at(9);
  const logbook = await openLogbook({ name: `test-session-end-${++n}`, clock, storage: null });
  opened.push(logbook);
  const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const spot = await logbook.addSpot({ name: 'Back field' });
  const packs = await logbook.addPacks({ count: 2, fits: [aircraft] });
  for (const p of packs) await logbook.setPackState(p, 'charged');
  return { logbook, aircraft, spot, packs };
}

describe('stale close', () => {
  it('does nothing while the session is fresh', async () => {
    const { logbook, spot } = await setup();
    await logbook.startSession({ spotId: spot });
    at(11, 59);
    expect(await logbook.closeStale()).toBeUndefined();
    expect((await logbook.fieldState()).session).toBeDefined();
  });

  it('closes after 3 hours with no Start or Stop, at the last Stop', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    at(9, 10);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at(9, 20);
    await logbook.stopFlight({});
    at(12, 20);
    const notice = await logbook.closeStale();
    expect(notice).toMatchObject({ sessionId: id, spotName: 'Back field', endedAt: new Date(2026, 10, 30, 9, 20).toISOString() });
    expect(await logbook.sessionEnd(id)).toEqual({ endedAt: notice!.endedAt, reason: 'stale' });
    expect((await logbook.fieldState()).session).toBeUndefined();
  });

  it('ends at the session start when no flight was flown', async () => {
    const { logbook, spot } = await setup();
    await logbook.startSession({ spotId: spot });
    at(13);
    expect((await logbook.closeStale())?.endedAt).toBe(new Date(2026, 10, 30, 9, 0).toISOString());
  });

  it('closes when the calendar day changes, even within 3 hours', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    at(23, 0);
    await logbook.startSession({ spotId: spot });
    at(23, 10);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at(23, 20);
    await logbook.stopFlight({});
    at(0, 30, 31);
    const notice = await logbook.closeStale();
    expect(notice?.endedAt).toBe(new Date(2026, 10, 30, 23, 20).toISOString());
  });

  it('keeps a running flight as Stop missed, sets its pack to Used and never ends before it began', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    at(9, 5);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at(13);
    const notice = await logbook.closeStale();
    expect(notice?.endedAt).toBe(new Date(2026, 10, 30, 9, 5).toISOString());
    const [flight] = await logbook.sessionFlights(id);
    expect(flight).toMatchObject({ stopMissed: true, pack: { chargeState: 'used' } });
    expect(flight.endedAt).toBeUndefined();
    const summary = await logbook.sessionSummary(id);
    expect(summary?.stopMissed).toHaveLength(1);
    expect(summary?.totalSeconds).toBe(0);
  });

  it('tells Fly once', async () => {
    const { logbook, spot } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    at(14);
    await logbook.closeStale();
    expect(await logbook.staleNotice()).toMatchObject({ sessionId: id, spotName: 'Back field' });
    await logbook.acknowledgeSession(id);
    expect(await logbook.staleNotice()).toBeUndefined();
  });

  it('leaves no running session alone and a second check does nothing', async () => {
    const { logbook, spot } = await setup();
    expect(await logbook.closeStale()).toBeUndefined();
    await logbook.startSession({ spotId: spot });
    at(14);
    await logbook.closeStale();
    expect(await logbook.closeStale()).toBeUndefined();
  });
});

describe('resume', () => {
  it('is offered for the last session on the same day and reopens it, Stop missed flight and all', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const id = await logbook.startSession({ spotId: spot });
    at(9, 30);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at(9, 40);
    await logbook.stopFlight({});
    at(9, 50);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[1] });
    at(13, 0);
    await logbook.closeStale(); // Stop missed
    at(15, 0);
    expect(await logbook.resumeOffer()).toMatchObject({ sessionId: id, spot: { name: 'Back field' } });
    expect(await logbook.resumeSession()).toBe(id);
    const state = await logbook.fieldState();
    expect(state.session?.id).toBe(id);
    expect(state.flight).toBeUndefined(); // the missed flight does not come back as running
    expect(state.flights.filter((f) => f.stopMissed)).toHaveLength(1);
    // resuming counts as activity, so it is not stale again at once
    expect(await logbook.closeStale()).toBeUndefined();
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
  });

  it('is not offered the next day or while a session runs', async () => {
    const { logbook, spot } = await setup();
    await logbook.startSession({ spotId: spot });
    expect(await logbook.resumeOffer()).toBeUndefined();
    await logbook.endSession();
    expect(await logbook.resumeOffer()).toBeDefined();
    at(9, 0, 31);
    expect(await logbook.resumeOffer()).toBeUndefined();
    await expect(logbook.resumeSession()).rejects.toThrow(/another day/);
  });
});

describe('session summary', () => {
  it('totals flights, airtime, packs, aircraft, crashes, notes and Stop missed', async () => {
    const { logbook, aircraft, spot, packs } = await setup();
    const second = await logbook.addAircraft({ name: 'Cinewhoop', kind: 'camera' });
    const id = await logbook.startSession({ spotId: spot });
    at(9, 0);
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at(9, 4);
    await logbook.stopFlight({ note: 'smooth' });
    await logbook.startFlight({ aircraftId: second, packId: packs[1] });
    at(9, 11);
    await logbook.stopFlight({ crash: true, note: 'tree' });
    await logbook.startFlight({ aircraftId: aircraft, packId: packs[0] });
    at(9, 15);
    await logbook.endSession();
    const s = (await logbook.sessionSummary(id))!;
    expect(s).toMatchObject({ flightCount: 3, totalSeconds: 15 * 60, longestSeconds: 7 * 60, crashes: 1, stopMissed: [] });
    expect(s.startedAt).toBe(new Date(2026, 10, 30, 9, 0).toISOString());
    expect(s.endedAt).toBe(new Date(2026, 10, 30, 9, 15).toISOString());
    expect(s.packs).toEqual([
      { number: packs[0], name: `Pack ${packs[0]}`, flights: 2, seconds: 8 * 60 },
      { number: packs[1], name: `Pack ${packs[1]}`, flights: 1, seconds: 7 * 60 },
    ]);
    expect(s.aircraft.map((a) => [a.name, a.flights, a.seconds])).toEqual([
      ['Nazgul', 2, 8 * 60],
      ['Cinewhoop', 1, 7 * 60],
    ]);
    expect(s.notes.map((x) => x.note)).toEqual(['smooth', 'tree']);
  });

  it('is pending after End until Done, and not after another-spot or stale closes', async () => {
    const { logbook, spot } = await setup();
    const other = await logbook.addSpot({ name: 'Pier' });
    const a = await logbook.startSession({ spotId: spot });
    await logbook.startSession({ spotId: other });
    expect(await logbook.pendingSummary()).toBeUndefined();
    await logbook.endSession();
    const pending = await logbook.pendingSummary();
    expect(pending?.spot.name).toBe('Pier');
    await logbook.acknowledgeSession(pending!.sessionId);
    expect(await logbook.pendingSummary()).toBeUndefined();
    expect(await logbook.sessionSummary(a)).toBeDefined();
    expect(await logbook.sessionSummary(9999)).toBeUndefined();
  });
});
