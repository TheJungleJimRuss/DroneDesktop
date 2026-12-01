import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { openLogbook, DEFAULT_CHECKLISTS, type Logbook } from './index';

let now = new Date('2026-11-30T09:00:00Z');
const clock = { now: () => now };
const at = (hhmm: string) => (now = new Date(`2026-11-30T${hhmm}:00Z`));
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  at('09:00');
  const logbook = await openLogbook({ name: `test-checklists-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}
afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function withSession() {
  const logbook = await fresh();
  const spot = await logbook.addSpot({ name: 'Back field' });
  const sessionId = await logbook.startSession({ spotId: spot });
  return { logbook, sessionId };
}

describe('default checklists', () => {
  it('has 8 Recreational and 12 Part 107 items', async () => {
    const logbook = await fresh();
    const rec = await logbook.checklist('recreational');
    const p107 = await logbook.checklist('part107');
    expect(rec.items).toHaveLength(8);
    expect(p107.items).toHaveLength(12);
    expect(rec.items.map((i) => i.text)).toEqual([...DEFAULT_CHECKLISTS.recreational]);
    expect(rec.items[0].text).toBe('TRUST cert + registration on me');
    expect(p107.items[11].text).toBe('Remote ID broadcasting');
    expect(rec.isDefault).toBe(true);
  });
});

describe('editing a checklist', () => {
  it('adds, renames, reorders, deletes and resets', async () => {
    const logbook = await fresh();
    await logbook.addChecklistItem('recreational', '  Spotter ready ');
    let list = await logbook.checklist('recreational');
    expect(list.isDefault).toBe(false);
    expect(list.items).toHaveLength(9);
    const added = list.items[8];
    expect(added.text).toBe('Spotter ready');
    await expect(logbook.addChecklistItem('recreational', '   ')).rejects.toThrow(/words/);

    await logbook.renameChecklistItem('recreational', added.id, 'Spotter briefed');
    await logbook.moveChecklistItem('recreational', added.id, 0);
    list = await logbook.checklist('recreational');
    expect(list.items[0].text).toBe('Spotter briefed');

    await logbook.removeChecklistItem('recreational', list.items[1].id);
    list = await logbook.checklist('recreational');
    expect(list.items).toHaveLength(8);
    // ids are never reused after a delete
    await logbook.addChecklistItem('recreational', 'New');
    const ids = (await logbook.checklist('recreational')).items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);

    await logbook.resetChecklist('recreational');
    list = await logbook.checklist('recreational');
    expect(list.isDefault).toBe(true);
    expect(list.items.map((i) => i.text)).toEqual([...DEFAULT_CHECKLISTS.recreational]);
    // the other mode is untouched
    expect((await logbook.checklist('part107')).items).toHaveLength(12);
  });
});

describe('preflight snapshot', () => {
  it('copies the checklist when opened and stamps each tick with its time', async () => {
    const { logbook, sessionId } = await withSession();
    expect(await logbook.preflight(sessionId)).toBeUndefined();
    const check = await logbook.openPreflight(sessionId);
    expect(check.items).toHaveLength(8);
    expect(check.ticked).toBe(0);
    at('09:05');
    await logbook.tickPreflightItem(sessionId, check.items[0].id, true);
    const after = (await logbook.preflight(sessionId))!;
    expect(after.items[0].tickedAt).toBe('2026-11-30T09:05:00.000Z');
    expect(after.ticked).toBe(1);
    await logbook.tickPreflightItem(sessionId, check.items[0].id, false);
    expect((await logbook.preflight(sessionId))!.items[0].tickedAt).toBeUndefined();
  });

  it('never changes when the checklist is edited later', async () => {
    const { logbook, sessionId } = await withSession();
    await logbook.openPreflight(sessionId);
    await logbook.addChecklistItem('recreational', 'Extra');
    await logbook.removeChecklistItem('recreational', 1);
    await logbook.renameChecklistItem('recreational', 2, 'Renamed');
    const check = (await logbook.preflight(sessionId))!;
    expect(check.items).toHaveLength(8);
    expect(check.items.map((i) => i.text)).toEqual([...DEFAULT_CHECKLISTS.recreational]);
    // the next session snapshots the edited list
    await logbook.endSession();
    const spot = (await logbook.spots())[0].id;
    const next = await logbook.startSession({ spotId: spot });
    const second = await logbook.openPreflight(next);
    expect(second.items).toHaveLength(8);
    expect(second.items.some((i) => i.text === 'Extra')).toBe(true);
    expect(second.items.some((i) => i.text === 'Renamed')).toBe(true);
  });

  it('locks when the session ends', async () => {
    const { logbook, sessionId } = await withSession();
    const check = await logbook.openPreflight(sessionId);
    await logbook.tickPreflightItem(sessionId, check.items[0].id, true);
    await logbook.endSession();
    await expect(logbook.tickPreflightItem(sessionId, check.items[1].id, true)).rejects.toThrow(/locked/);
    await expect(logbook.tickPreflightItem(sessionId, check.items[0].id, false)).rejects.toThrow(/locked/);
    const locked = (await logbook.preflight(sessionId))!;
    expect(locked.locked).toBe(true);
    expect(locked.ticked).toBe(1);
  });

  it('also locks when a new spot ends the session', async () => {
    const { logbook, sessionId } = await withSession();
    const check = await logbook.openPreflight(sessionId);
    const other = await logbook.addSpot({ name: 'Pier' });
    await logbook.startSession({ spotId: other });
    await expect(logbook.tickPreflightItem(sessionId, check.items[0].id, true)).rejects.toThrow(/locked/);
  });
});

describe('preflight status', () => {
  it('is skipped when never opened or nothing is ticked, partial with some ticks, done with all', async () => {
    const { logbook, sessionId } = await withSession();
    expect(await logbook.preflightStatus(sessionId)).toBe('skipped');
    const check = await logbook.openPreflight(sessionId);
    expect(await logbook.preflightStatus(sessionId)).toBe('skipped');
    await logbook.tickPreflightItem(sessionId, check.items[0].id, true);
    expect(await logbook.preflightStatus(sessionId)).toBe('partial');
    for (const item of check.items) await logbook.tickPreflightItem(sessionId, item.id, true);
    expect(await logbook.preflightStatus(sessionId)).toBe('done');
  });

  it('passing the gate is remembered and shows in the field state progress', async () => {
    const { logbook, sessionId } = await withSession();
    expect((await logbook.fieldState()).session?.preflight).toBeUndefined();
    await logbook.passPreflight(sessionId); // Start anyway without ever opening the list
    const progress = (await logbook.fieldState()).session?.preflight;
    expect(progress).toEqual({ ticked: 0, total: 8, passed: true });
    expect(await logbook.preflightStatus(sessionId)).toBe('skipped');
  });
});

describe('schema version 5', () => {
  it('upgrades a version 4 database with sessions intact and an empty checklists table', async () => {
    const name = `test-checklists-upgrade-${++dbCount}`;
    const old = new Dexie(name);
    old.version(4).stores({
      settings: 'key',
      aircraft: '++id',
      gear: '++id',
      flights: '++id, aircraftId, packId, sessionId',
      maintenance: '++id, aircraftId, gearId',
      packs: 'number, chargeState, *fits',
      counters: 'name',
      spots: '++id',
      sessions: '++id, spotId',
    });
    await old.open();
    await old.table('spots').add({ name: 'Old field', addedAt: '2026-11-01T00:00:00.000Z' });
    await old.table('sessions').add({
      spotId: 1,
      mode: 'recreational',
      startedAt: '2026-11-01T09:00:00.000Z',
      endedAt: '2026-11-01T10:00:00.000Z',
      endReason: 'end',
    });
    old.close();

    const logbook = await openLogbook({ name, clock, storage: null });
    opened.push(logbook);
    expect(logbook.schemaVersion).toBe(6);
    expect(await logbook.preflight(1)).toBeUndefined();
    expect(await logbook.preflightStatus(1)).toBe('skipped');
    expect((await logbook.checklist('recreational')).isDefault).toBe(true);
    await logbook.addChecklistItem('recreational', 'x');
    expect((await logbook.checklist('recreational')).items).toHaveLength(9);
  });
});
