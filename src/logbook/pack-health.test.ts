import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-30T12:00:00Z');
const clock = { now: () => now };
const on = (iso: string) => (now = new Date(iso));
const afterDays = (days: number) => (now = new Date(now.getTime() + days * 86_400_000));
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  on('2026-11-30T12:00:00Z');
  const logbook = await openLogbook({ name: `test-pack-health-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** An FPV quad, a spot and Charged packs 1-3 that fit it, with a session running. */
async function setup() {
  const logbook = await fresh();
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const spot = await logbook.addSpot({ name: 'Back field' });
  const packs = await logbook.addPacks({ count: 3, fits: [quad] });
  for (const n of packs) await logbook.setPackState(n, 'charged');
  await logbook.startSession({ spotId: spot });
  return { logbook, quad, spot, packs };
}

async function fly(logbook: Logbook, aircraftId: number, packId: number, stop: { packPuffed?: boolean; crash?: boolean } = {}) {
  await logbook.startFlight({ aircraftId, packId });
  afterDays(0);
  on(new Date(now.getTime() + 5 * 60_000).toISOString());
  await logbook.stopFlight(stop);
}

/** Sets a pack's cycles by cycling Used -> Charged. */
async function cycle(logbook: Logbook, pack: number, times: number) {
  for (let i = 0; i < times; i++) {
    await logbook.setPackState(pack, 'used');
    await logbook.setPackState(pack, 'charged');
  }
}

describe('schema version 7', () => {
  it('upgrades a version 6 database, keeping packs and adding empty pack notes', async () => {
    const name = 'test-pack-health-v6-upgrade';
    const v6 = new Dexie(name);
    v6.version(1).stores({ settings: 'key' });
    v6.version(3).stores({ packs: 'number, chargeState, *fits', counters: 'name', flights: '++id, aircraftId, packId' });
    await v6.table('packs').put({ number: 1, chargeState: 'used', cycles: 4, fits: [], addedAt: '2026-11-01T00:00:00.000Z' });
    v6.close();
    const logbook = await openLogbook({ name, clock, storage: null });
    opened.push(logbook);
    expect(logbook.schemaVersion).toBe(7);
    expect(await logbook.packNotes(1)).toEqual([]);
    const pack = await logbook.pack(1);
    expect(pack).toMatchObject({ cycles: 4, chargeState: 'used' });
    expect(pack?.flag).toBeUndefined();
    // a pack from before the state time was kept counts from the day it was added: Used for 29 days
    expect(pack?.reminder).toBe('used');
  });
});

describe('pack notes', () => {
  it('keeps a newest-first timeline that can be edited and deleted', async () => {
    const { logbook, packs } = await setup();
    const first = await logbook.addPackNote(packs[0], { kind: 'damaged', text: 'Dented corner' });
    afterDays(1);
    await logbook.addPackNote(packs[0], { kind: 'other', text: 'Rebalanced' });
    afterDays(1);
    const last = await logbook.addPackNote(packs[0], { kind: 'ok' });
    expect((await logbook.packNotes(packs[0])).map((n) => n.kind)).toEqual(['ok', 'other', 'damaged']);
    expect(await logbook.packNotes(packs[1])).toEqual([]);

    await logbook.editPackNote(first, { kind: 'puffed', text: 'Swelling' });
    expect((await logbook.packNotes(packs[0])).at(-1)).toMatchObject({ kind: 'puffed', text: 'Swelling', at: '2026-11-30T12:00:00.000Z' });
    await logbook.deletePackNote(last);
    expect((await logbook.packNotes(packs[0])).map((n) => n.kind)).toEqual(['other', 'puffed']);
  });

  it('asks for text on Other only, and for a real pack', async () => {
    const { logbook, packs } = await setup();
    await expect(logbook.addPackNote(packs[0], { kind: 'other', text: '  ' })).rejects.toThrow(/write/i);
    await expect(logbook.addPackNote(99, { kind: 'puffed' })).rejects.toThrow(/not found/i);
    await expect(logbook.addPackNote(packs[0], { kind: 'nope' as never })).rejects.toThrow();
    await logbook.addPackNote(packs[0], { kind: 'puffed' });
  });

  it('goes with the pack when it is deleted', async () => {
    const { logbook } = await setup();
    const [fresh] = await logbook.addPacks({ count: 1 });
    await logbook.addPackNote(fresh, { kind: 'damaged' });
    await logbook.deletePack(fresh);
    expect(await logbook.packNotes(fresh)).toEqual([]);
  });
});

describe('flagged packs', () => {
  it('flags on Puffed or Damaged until an OK again comes after it', async () => {
    const { logbook, packs } = await setup();
    const [a, b] = packs;
    expect((await logbook.pack(a))?.flag).toBeUndefined();

    await logbook.addPackNote(a, { kind: 'damaged' });
    await logbook.addPackNote(b, { kind: 'puffed' });
    expect((await logbook.pack(a))?.flag).toBe('damaged');
    expect((await logbook.pack(b))?.flag).toBe('puffed');

    afterDays(1);
    await logbook.addPackNote(a, { kind: 'other', text: 'Looked at it' });
    expect((await logbook.pack(a))?.flag).toBe('damaged'); // Other never clears a flag
    afterDays(1);
    await logbook.addPackNote(a, { kind: 'ok' });
    expect((await logbook.pack(a))?.flag).toBeUndefined();
    afterDays(1);
    await logbook.addPackNote(a, { kind: 'puffed' }); // a new Puffed after the OK flags it again
    expect((await logbook.pack(a))?.flag).toBe('puffed');
    expect((await logbook.packList()).charged.filter((p) => p.flag).map((p) => p.number)).toEqual([a, b]);
  });

  it('un-flags when the answering note is deleted or the flagging note is edited to OK again', async () => {
    const { logbook, packs } = await setup();
    const [a] = packs;
    const puffed = await logbook.addPackNote(a, { kind: 'puffed' });
    afterDays(1);
    const ok = await logbook.addPackNote(a, { kind: 'ok' });
    expect((await logbook.pack(a))?.flag).toBeUndefined();
    await logbook.deletePackNote(ok);
    expect((await logbook.pack(a))?.flag).toBe('puffed');
    await logbook.editPackNote(puffed, { kind: 'ok' });
    expect((await logbook.pack(a))?.flag).toBeUndefined();
  });

  it('Stop with "Pack puffed" saves a Puffed note that flags that pack only', async () => {
    const { logbook, quad, packs } = await setup();
    await fly(logbook, quad, packs[0], { packPuffed: true });
    expect(await logbook.packNotes(packs[0])).toMatchObject([{ kind: 'puffed', text: '' }]);
    expect((await logbook.pack(packs[0]))?.flag).toBe('puffed');
    expect((await logbook.pack(packs[1]))?.flag).toBeUndefined();
    await fly(logbook, quad, packs[1]);
    expect(await logbook.packNotes(packs[1])).toEqual([]);
  });

  it('ending the session from Stop can flag the pack too', async () => {
    const { logbook, quad, packs } = await setup();
    await logbook.startFlight({ aircraftId: quad, packId: packs[2] });
    on(new Date(now.getTime() + 60_000).toISOString());
    await logbook.endSession({ packPuffed: true });
    expect((await logbook.pack(packs[2]))?.flag).toBe('puffed');
  });

  it('the suggestion skips a flagged pack but the picker still lists it, flagged', async () => {
    const { logbook, quad, packs } = await setup();
    expect((await logbook.startSuggestion(quad)).pack?.number).toBe(packs[0]);
    await logbook.addPackNote(packs[0], { kind: 'puffed' });
    const suggestion = await logbook.startSuggestion(quad);
    expect(suggestion.pack?.number).toBe(packs[1]);
    expect(suggestion.packs.find((p) => p.number === packs[0])?.flag).toBe('puffed');
    // a flagged pack is never the fallback either
    for (const n of [packs[1], packs[2]]) await logbook.addPackNote(n, { kind: 'damaged' });
    expect((await logbook.startSuggestion(quad)).pack).toBeUndefined();
    // and Start itself is never blocked
    await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    expect((await logbook.fieldState()).flight?.pack.number).toBe(packs[0]);
  });
});

describe('Retire? hints', () => {
  it('shows at 150 cycles and not before', async () => {
    const { logbook, packs } = await setup();
    await cycle(logbook, packs[0], 149);
    expect((await logbook.pack(packs[0]))).toMatchObject({ cycles: 149 });
    expect((await logbook.pack(packs[0]))?.hint).toBeUndefined();
    expect(await logbook.needsAttention()).toEqual([]);
    await cycle(logbook, packs[0], 1);
    expect((await logbook.pack(packs[0]))?.hint).toBe('cycles');
    expect(await logbook.needsAttention()).toMatchObject([{ kind: 'retire-hint', number: packs[0], reason: 'cycles', cycles: 150 }]);
  });

  it('Keep flying hides the cycle hint until 50 more cycles, then every 50', async () => {
    const { logbook, packs } = await setup();
    const [a] = packs;
    await cycle(logbook, a, 150);
    await logbook.keepFlying(a);
    expect((await logbook.pack(a))?.hint).toBeUndefined();
    await cycle(logbook, a, 49);
    expect((await logbook.pack(a))).toMatchObject({ cycles: 199 });
    expect((await logbook.pack(a))?.hint).toBeUndefined();
    await cycle(logbook, a, 1);
    expect((await logbook.pack(a))?.hint).toBe('cycles'); // 200
    await logbook.keepFlying(a);
    await cycle(logbook, a, 49);
    expect((await logbook.pack(a))?.hint).toBeUndefined(); // 249
    await cycle(logbook, a, 1);
    expect((await logbook.pack(a))?.hint).toBe('cycles'); // 250
  });

  it('Keep flying before the threshold changes nothing', async () => {
    const { logbook, packs } = await setup();
    await cycle(logbook, packs[0], 10);
    await logbook.keepFlying(packs[0]);
    await cycle(logbook, packs[0], 140);
    expect((await logbook.pack(packs[0]))?.hint).toBe('cycles');
  });

  it("a flag's hint clears only with OK again, whatever Keep flying does", async () => {
    const { logbook, packs } = await setup();
    const [a] = packs;
    await logbook.addPackNote(a, { kind: 'puffed' });
    expect((await logbook.pack(a))?.hint).toBe('flagged');
    await logbook.keepFlying(a);
    expect((await logbook.pack(a))?.hint).toBe('flagged');
    expect(await logbook.needsAttention()).toMatchObject([{ kind: 'retire-hint', number: a, reason: 'flagged', flag: 'puffed' }]);
    afterDays(1);
    await logbook.addPackNote(a, { kind: 'ok' });
    expect((await logbook.pack(a))?.hint).toBeUndefined();
    expect(await logbook.needsAttention()).toEqual([]);
  });

  it('a flagged pack at 150 cycles shows one hint, and the cycle hint returns after OK again', async () => {
    const { logbook, packs } = await setup();
    const [a] = packs;
    await cycle(logbook, a, 150);
    await logbook.addPackNote(a, { kind: 'damaged' });
    expect((await logbook.needsAttention()).filter((i) => i.kind === 'retire-hint')).toHaveLength(1);
    expect((await logbook.pack(a))?.hint).toBe('flagged');
    afterDays(1);
    await logbook.addPackNote(a, { kind: 'ok' });
    expect((await logbook.pack(a))?.hint).toBe('cycles');
  });

  it('a retired pack gets no hint or reminder', async () => {
    const { logbook, packs } = await setup();
    await logbook.addPackNote(packs[0], { kind: 'puffed' });
    await logbook.setPackState(packs[0], 'retired');
    afterDays(10);
    const pack = await logbook.pack(packs[0]);
    expect(pack?.hint).toBeUndefined();
    expect(pack?.flag).toBeUndefined();
    expect((await logbook.needsAttention()).some((i) => i.kind === 'retire-hint' && i.number === packs[0])).toBe(false);
  });
});

describe('pack reminders', () => {
  it('Charged packs are due 3 days after entering Charged, not before', async () => {
    const { logbook, packs } = await setup();
    on('2026-12-02T11:59:00Z'); // 2 days 23 h 59 min after the packs were charged
    expect(await logbook.needsAttention()).toEqual([]);
    on('2026-12-03T12:00:00Z');
    expect(await logbook.needsAttention()).toEqual([
      { kind: 'pack-reminder', key: 'reminder-charged', reason: 'charged', numbers: packs, count: 3 },
    ]);
    expect((await logbook.pack(packs[0]))?.reminder).toBe('charged');
  });

  it('Used packs are due after 7 days, timed from when they became Used', async () => {
    const { logbook, quad, packs } = await setup();
    await fly(logbook, quad, packs[0]); // Used at 12:05
    on('2026-12-07T12:04:00Z');
    expect((await logbook.needsAttention()).filter((i) => i.key === 'reminder-used')).toEqual([]);
    on('2026-12-07T12:05:00Z'); // exactly 7 days
    expect((await logbook.needsAttention()).find((i) => i.key === 'reminder-used')).toEqual({
      kind: 'pack-reminder',
      key: 'reminder-used',
      reason: 'used',
      numbers: [packs[0]],
      count: 1,
    });
  });

  it('one line per reason: Charged first, then Used', async () => {
    const { logbook, quad, packs } = await setup();
    await fly(logbook, quad, packs[0]);
    afterDays(8);
    const items = (await logbook.needsAttention()).filter((i) => i.kind === 'pack-reminder');
    expect(items.map((i) => [i.key, 'numbers' in i ? i.numbers : []])).toEqual([
      ['reminder-charged', [packs[1], packs[2]]],
      ['reminder-used', [packs[0]]],
    ]);
  });

  it('a pack that moves state restarts its clock; a Stop on a Used pack does not', async () => {
    const { logbook, quad, packs } = await setup();
    afterDays(2);
    await logbook.setPackState(packs[0], 'used'); // Used now
    afterDays(5);
    await logbook.setPackState(packs[0], 'used'); // already Used: no restart
    await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    await logbook.stopFlight({}); // Used -> Used: no restart
    afterDays(1); // 6 days + 5 min of Used
    expect((await logbook.pack(packs[0]))?.reminder).toBeUndefined();
    afterDays(1);
    expect((await logbook.pack(packs[0]))?.reminder).toBe('used');
  });

  it('Storage and Retired packs get none, however long they sit', async () => {
    const { logbook, packs } = await setup();
    await logbook.setPackState(packs[0], 'storage');
    await logbook.setPackState(packs[1], 'retired');
    afterDays(100);
    const items = await logbook.needsAttention();
    expect(items).toEqual([{ kind: 'pack-reminder', key: 'reminder-charged', reason: 'charged', numbers: [packs[2]], count: 1 }]);
    expect((await logbook.pack(packs[0]))?.reminder).toBeUndefined();
  });

  it('new packs start in Storage, so they never remind', async () => {
    const logbook = await fresh();
    await logbook.addPacks({ count: 2 });
    afterDays(30);
    expect(await logbook.needsAttention()).toEqual([]);
  });

  it('a stale close sets the pack Used from that moment', async () => {
    const { logbook, quad, packs } = await setup();
    await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
    afterDays(1);
    await logbook.closeStale();
    expect((await logbook.pack(packs[0]))?.chargeState).toBe('used');
    afterDays(6);
    expect((await logbook.pack(packs[0]))?.reminder).toBeUndefined();
    afterDays(1);
    expect((await logbook.pack(packs[0]))?.reminder).toBe('used');
  });
});

describe('needs attention order', () => {
  it('puts pack crash checks, then Retire? hints, then pack reminders', async () => {
    const { logbook, quad, packs } = await setup();
    await fly(logbook, quad, packs[0], { crash: true }); // pack crash check (and aircraft check)
    await logbook.addPackNote(packs[1], { kind: 'puffed' });
    afterDays(8);
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual([
      'aircraft-crash-check',
      'pack-crash-check',
      'retire-hint',
      'pack-reminder',
      'pack-reminder',
    ]);
  });
});
