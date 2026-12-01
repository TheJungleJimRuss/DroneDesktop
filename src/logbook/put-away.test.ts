import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T12:00:00Z');
const clock = { now: () => now };
const on = (iso: string) => (now = new Date(iso));
const later = (minutes: number) => on(new Date(now.getTime() + minutes * 60_000).toISOString());
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  on('2026-11-30T12:00:00Z');
  const logbook = await openLogbook({ name: `test-put-away-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** An FPV quad, two spots and Charged packs 1-4 that fit the quad. */
async function setup() {
  const logbook = await fresh();
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const field = await logbook.addSpot({ name: 'Back field' });
  const pier = await logbook.addSpot({ name: 'Pier' });
  const packs = await logbook.addPacks({ count: 4, fits: [quad] });
  for (const n of packs) await logbook.setPackState(n, 'charged');
  return { logbook, quad, field, pier, packs };
}

/** Starts a flight, advances the clock five minutes and stops it. Returns the flight id. */
async function fly(logbook: Logbook, aircraftId: number, packId: number, stop: { crash?: boolean; accident?: boolean } = {}) {
  const id = await logbook.startFlight({ aircraftId, packId });
  later(5);
  await logbook.stopFlight(stop);
  return id;
}

const kinds = async (logbook: Logbook) => (await logbook.putAway()).rows.map((r) => r.kind);

describe('put-away rows', () => {
  it('is empty before any session ends, while one runs, and for a session with no flights', async () => {
    const { logbook, quad, field, packs } = await setup();
    expect(await logbook.putAway()).toEqual({ sessions: [], rows: [], left: 0 });
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    expect((await logbook.putAway()).rows).toEqual([]);
    await logbook.endSession();
    expect((await logbook.putAway()).left).toBe(2);

    // an empty session adds nothing
    await logbook.doneForNow();
    await logbook.startSession({ spotId: field });
    await logbook.endSession();
    expect(await logbook.putAway()).toEqual({ sessions: [], rows: [], left: 0 });
  });

  it('derives the rows in order: Stop missed, accident, crash checks, Used packs, then Back up', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field, mode: 'part107' });
    await fly(logbook, quad, packs[0]);
    const crashed = await fly(logbook, quad, packs[1], { crash: true, accident: true });
    const missed = await logbook.startFlight({ aircraftId: quad, packId: packs[2] });
    on('2026-12-01T09:00:00Z'); // the next day: the session closes itself with a Stop missed flight
    await logbook.closeStale();

    const list = await logbook.putAway();
    expect(list.sessions).toEqual([{ id: 1, spotName: 'Back field', endedAt: expect.any(String) }]);
    expect(list.rows.map((r) => r.kind)).toEqual(['stop-missed', 'accident', 'aircraft-crash-check', 'pack-crash-check', 'used-packs', 'backup']);
    expect(list.left).toBe(6);
    expect(list.rows[0]).toMatchObject({ kind: 'stop-missed', flightId: missed, sessionId: 1, aircraft: 'Nazgul', pack: packs[2] });
    expect(list.rows[1]).toMatchObject({ kind: 'accident', flightId: crashed });
    expect(list.rows[2]).toMatchObject({ kind: 'aircraft-crash-check', aircraftId: quad, crashes: 1 });
    expect(list.rows[3]).toMatchObject({ kind: 'pack-crash-check', number: packs[1] });
    expect(list.rows[4]).toEqual({ kind: 'used-packs', key: 'used-packs', numbers: [packs[0], packs[1], packs[2]] });
    expect(list.rows[5]).toEqual({ kind: 'backup', key: 'backup', flights: 3 });
  });

  it('only covers crash checks and accidents from these sessions', async () => {
    const { logbook, quad, field, packs } = await setup();
    const cam = await logbook.addAircraft({ name: 'Mavic', kind: 'camera' });
    await logbook.setPackFits(packs[3], [cam]);
    await logbook.startSession({ spotId: field });
    await fly(logbook, cam, packs[3], { crash: true });
    await logbook.endSession();
    await logbook.doneForNow();

    later(10);
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await logbook.endSession();
    expect(await kinds(logbook)).toEqual(['used-packs', 'backup']);
    // the older crash keeps its needs-attention lines
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['aircraft-crash-check', 'pack-crash-check']);
  });
});

describe('auto-ticking', () => {
  it('rows drop out when their item is resolved anywhere in the app', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field, mode: 'part107' });
    const crashed = await fly(logbook, quad, packs[0], { crash: true, accident: true });
    await fly(logbook, quad, packs[1]);
    const missed = await logbook.startFlight({ aircraftId: quad, packId: packs[2] });
    on('2026-12-01T09:00:00Z');
    await logbook.closeStale();
    expect((await logbook.putAway()).left).toBe(6);

    // Fix end time from the flight page
    await logbook.fixStopMissed(missed, { durationSeconds: 300 });
    expect(await kinds(logbook)).toEqual(['accident', 'aircraft-crash-check', 'pack-crash-check', 'used-packs', 'backup']);
    await logbook.markReported(crashed);
    await logbook.clearAircraftCrashCheck(quad);
    await logbook.clearPackCrashCheck(packs[0]);
    expect(await kinds(logbook)).toEqual(['used-packs', 'backup']);

    // a pack set from Packs drops out of the Used packs row
    await logbook.setPackState(packs[0], 'charged');
    expect((await logbook.putAway()).rows[0]).toMatchObject({ numbers: [packs[1], packs[2]] });
    await logbook.setPackState(packs[1], 'storage');
    await logbook.setPackState(packs[2], 'charged');
    expect(await kinds(logbook)).toEqual(['backup']);

    // Back up ticks only when the backup counts
    await logbook.createBackup();
    expect(await kinds(logbook)).toEqual(['backup']);
    later(1);
    await logbook.markBackedUp();
    expect(await logbook.putAway()).toEqual({ sessions: [], rows: [], left: 0 });
  });

  it('a crash repaired with a linked maintenance entry ticks the aircraft check, and a deleted flight takes its rows', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field });
    const crashed = await fly(logbook, quad, packs[0], { crash: true });
    await logbook.endSession();
    expect(await kinds(logbook)).toEqual(['aircraft-crash-check', 'pack-crash-check', 'used-packs', 'backup']);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-30', kind: 'repair', note: 'new arm', flightId: crashed });
    expect(await kinds(logbook)).toEqual(['pack-crash-check', 'used-packs', 'backup']);
    await logbook.deleteFlight(crashed);
    // the pack stays Used, but no flight of these sessions used it any more, and none is left to back up
    expect(await logbook.putAway()).toEqual({ sessions: [], rows: [], left: 0 });
    expect((await logbook.pack(packs[0]))?.chargeState).toBe('used');
  });

  it('a retired pack drops out of the crash check and Used packs rows', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0], { crash: true });
    await logbook.endSession();
    await logbook.setPackState(packs[0], 'retired');
    expect(await kinds(logbook)).toEqual(['aircraft-crash-check', 'backup']);
  });
});

describe('Charge all / Store all', () => {
  it('sets each Used pack to Charged or Storage, one cycle each', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await fly(logbook, quad, packs[1]);
    await fly(logbook, quad, packs[2]);
    await logbook.endSession();
    await logbook.putAwayPacks({ charge: [packs[0], packs[2]], store: [packs[1]] });
    expect((await logbook.pack(packs[0]))).toMatchObject({ chargeState: 'charged', cycles: 1 });
    expect((await logbook.pack(packs[1]))).toMatchObject({ chargeState: 'storage', cycles: 1 });
    expect((await logbook.pack(packs[2]))).toMatchObject({ chargeState: 'charged', cycles: 1 });
    expect(await kinds(logbook)).toEqual(['backup']);
  });

  it('leaves a pack alone that was set elsewhere in the meantime', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await logbook.endSession();
    await logbook.setPackState(packs[0], 'storage');
    await logbook.putAwayPacks({ charge: [packs[0]], store: [] });
    expect((await logbook.pack(packs[0]))).toMatchObject({ chargeState: 'storage', cycles: 1 });
  });
});

describe('combining sessions', () => {
  it('covers every ended session since the last put-away, packs merged, one backup row', async () => {
    const { logbook, quad, field, pier, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await fly(logbook, quad, packs[1]);
    await logbook.endSession();
    later(60);
    await logbook.startSession({ spotId: pier });
    await fly(logbook, quad, packs[2]);
    await logbook.endSession();

    const list = await logbook.putAway();
    expect(list.sessions.map((s) => s.spotName)).toEqual(['Back field', 'Pier']);
    expect(list.rows).toEqual([
      { kind: 'used-packs', key: 'used-packs', numbers: [packs[0], packs[1], packs[2]] },
      { kind: 'backup', key: 'backup', flights: 3 },
    ]);
    expect(list.left).toBe(2);
  });

  it('a session whose chores are all done drops out of the count', async () => {
    const { logbook, quad, field, pier, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await logbook.endSession();
    await logbook.putAwayPacks({ charge: [packs[0]], store: [] });
    later(1);
    await logbook.markBackedUp();
    later(60);
    await logbook.startSession({ spotId: pier });
    await fly(logbook, quad, packs[1]);
    await logbook.endSession();
    expect((await logbook.putAway()).sessions.map((s) => s.spotName)).toEqual(['Pier']);
  });

  it('leaves out packs flying in a session that is still running', async () => {
    const { logbook, quad, field, pier, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await logbook.endSession();
    later(30);
    await logbook.startSession({ spotId: pier });
    await fly(logbook, quad, packs[0]); // Used again, in the running session
    await fly(logbook, quad, packs[1]);
    expect(await kinds(logbook)).toEqual(['backup']);
    await logbook.endSession();
    expect((await logbook.putAway()).rows[0]).toMatchObject({ kind: 'used-packs', numbers: [packs[0], packs[1]] });
  });

  it('a resumed session adds nothing until it ends again', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await logbook.endSession();
    await logbook.doneForNow();
    expect((await logbook.putAway()).left).toBe(0);

    later(20);
    await logbook.resumeSession();
    await fly(logbook, quad, packs[1]);
    expect((await logbook.putAway()).left).toBe(0);
    await logbook.endSession();
    const list = await logbook.putAway();
    expect(list.sessions.map((s) => s.spotName)).toEqual(['Back field']);
    expect(list.rows).toEqual([
      { kind: 'used-packs', key: 'used-packs', numbers: [packs[0], packs[1]] },
      { kind: 'backup', key: 'backup', flights: 2 },
    ]);
  });
});

describe('Done for now', () => {
  it('clears the list while open items keep their needs-attention lines and the backup nudge', async () => {
    const { logbook, quad, field, pier, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0], { crash: true });
    await logbook.endSession();
    await logbook.doneForNow();
    expect(await logbook.putAway()).toEqual({ sessions: [], rows: [], left: 0 });
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['aircraft-crash-check', 'pack-crash-check']);
    on('2026-12-08T12:00:00Z');
    expect(await logbook.backupNudge()).toBe(true);

    // the next session starts a fresh list
    await logbook.startSession({ spotId: pier });
    await fly(logbook, quad, packs[1]);
    await logbook.endSession();
    const list = await logbook.putAway();
    expect(list.sessions.map((s) => s.spotName)).toEqual(['Pier']);
    expect(list.rows.map((r) => r.kind)).toEqual(['used-packs', 'backup']);
    expect(list.rows[0]).toMatchObject({ numbers: [packs[1]] });
  });

  it('keeps the mark in the backup', async () => {
    const { logbook, quad, field, packs } = await setup();
    await logbook.startSession({ spotId: field });
    await fly(logbook, quad, packs[0]);
    await logbook.endSession();
    await logbook.doneForNow();
    const file = await logbook.createBackup();
    await logbook.restoreBackup(file.text);
    expect((await logbook.putAway()).left).toBe(0);
  });
});
