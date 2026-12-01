import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

let now = new Date('2026-11-01T12:00:00Z');
const clock = { now: () => now };
const on = (iso: string) => (now = new Date(iso));
const minutes = (n: number) => on(new Date(now.getTime() + n * 60_000).toISOString());
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  on('2026-11-01T12:00:00Z');
  const logbook = await openLogbook({ name: `test-maintenance-${++dbCount}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function setup() {
  const logbook = await fresh();
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const radio = await logbook.addGear({ name: 'Radio', category: 'radio' });
  const spot = await logbook.addSpot({ name: 'Back field' });
  const [pack] = await logbook.addPacks({ count: 1, fits: [quad] });
  await logbook.setPackState(pack, 'charged');
  await logbook.startSession({ spotId: spot });
  return { logbook, quad, radio, pack };
}

/** One finished five-minute flight; the pack goes back to Charged so the next Start is clean. */
async function fly(logbook: Logbook, aircraftId: number, packId: number, crash = false): Promise<number> {
  minutes(1);
  const id = await logbook.startFlight({ aircraftId, packId });
  minutes(5);
  await logbook.stopFlight({ crash });
  await logbook.setPackState(packId, 'charged');
  return id;
}

async function flyMany(logbook: Logbook, aircraftId: number, packId: number, count: number) {
  for (let i = 0; i < count; i++) await fly(logbook, aircraftId, packId);
}

const dueNames = async (logbook: Logbook) => (await logbook.needsAttention()).filter((i) => i.kind === 'inspection-due');

describe('maintenance entries', () => {
  it('adds an entry to an aircraft or gear and lists it newest first', async () => {
    const { logbook, quad, radio } = await setup();
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'part-swap', note: 'New props', parts: '4x 5in props' });
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'firmware', note: 'Betaflight 4.5' });
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-10-20', kind: 'repair', note: 'Resoldered' });
    await logbook.addMaintenanceEntry({ gearId: radio }, { date: '2026-10-25', kind: 'other', note: 'Gimbal tension' });

    const history = await logbook.aircraftHistory(quad);
    const entries = history!.timeline.flatMap((t) => (t.type === 'entry' ? [t.entry] : []));
    expect(entries.map((e) => [e.date, e.kind, e.note])).toEqual([
      ['2026-11-01', 'firmware', 'Betaflight 4.5'], // same date: the later add comes first
      ['2026-11-01', 'part-swap', 'New props'],
      ['2026-10-20', 'repair', 'Resoldered'],
    ]);
    expect(entries[1].parts).toBe('4x 5in props');
    const gear = await logbook.gearHistory(radio);
    expect(gear!.timeline.map((t) => t.type)).toEqual(['entry']);
  });

  it('rejects a bad date, a future date, an unknown kind and a missing item', async () => {
    const { logbook, quad, radio } = await setup();
    const ok = { date: '2026-11-01', kind: 'repair', note: 'x' } as const;
    await expect(logbook.addMaintenanceEntry({ aircraftId: quad }, { ...ok, date: 'yesterday' })).rejects.toThrow(/date/i);
    await expect(logbook.addMaintenanceEntry({ aircraftId: quad }, { ...ok, date: '2026-12-25' })).rejects.toThrow(/later than today/i);
    await expect(logbook.addMaintenanceEntry({ aircraftId: quad }, { ...ok, kind: 'polish' as never })).rejects.toThrow(/kind/i);
    await expect(logbook.addMaintenanceEntry({ aircraftId: 999 }, ok)).rejects.toThrow(/not found/i);
    await expect(logbook.addMaintenanceEntry({ gearId: radio }, { ...ok, flightId: 1 })).rejects.toThrow(/gear/i);
  });

  it('edits and deletes an entry', async () => {
    const { logbook, quad } = await setup();
    const id = await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'other', note: 'Looked at it' });
    await logbook.editMaintenanceEntry(id, { kind: 'repair', note: 'Fixed the arm', parts: ' arm ', date: '2026-10-30' });
    const [entry] = (await logbook.aircraftHistory(quad))!.timeline.flatMap((t) => (t.type === 'entry' ? [t.entry] : []));
    expect(entry).toMatchObject({ kind: 'repair', note: 'Fixed the arm', parts: 'arm', date: '2026-10-30' });
    await logbook.deleteMaintenanceEntry(id);
    expect((await logbook.aircraftHistory(quad))!.timeline).toEqual([]);
    await expect(logbook.deleteMaintenanceEntry(id)).rejects.toThrow(/not found/i);
  });

  it('an item with entries can only be retired, not deleted', async () => {
    const { logbook, quad, radio } = await setup();
    await logbook.addMaintenanceEntry({ gearId: radio }, { date: '2026-11-01', kind: 'other', note: '' });
    await expect(logbook.deleteGear(radio)).rejects.toThrow(/retire/i);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'other', note: '' });
    expect((await logbook.aircraft(quad))?.deletable).toBe(false);
  });
});

describe('Inspection due', () => {
  it('comes due at 25 flights since the aircraft was added, and fills its needs-attention slot', async () => {
    const { logbook, quad, pack } = await setup();
    await flyMany(logbook, quad, pack, 24);
    expect((await logbook.aircraftHistory(quad))!.totals.flightsSinceInspection).toBe(24);
    expect(await dueNames(logbook)).toEqual([]);
    await fly(logbook, quad, pack);
    expect(await dueNames(logbook)).toMatchObject([{ kind: 'inspection-due', aircraftId: quad, name: 'Nazgul', flights: 25 }]);
  });

  it('only an Inspection entry resets the count; other kinds do not', async () => {
    const { logbook, quad, pack } = await setup();
    await flyMany(logbook, quad, pack, 25);
    for (const kind of ['repair', 'part-swap', 'firmware', 'other'] as const) {
      await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind, note: '' });
    }
    expect(await dueNames(logbook)).toHaveLength(1);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'inspection', note: 'All good' });
    expect(await dueNames(logbook)).toEqual([]);
    expect((await logbook.aircraftHistory(quad))!.totals.flightsSinceInspection).toBe(0);
    await flyMany(logbook, quad, pack, 3);
    expect((await logbook.aircraftHistory(quad))!.totals.flightsSinceInspection).toBe(3);
  });

  it('deleting an Inspection restores the count from the one before', async () => {
    const { logbook, quad, pack } = await setup();
    await flyMany(logbook, quad, pack, 10);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'inspection', note: 'first' });
    await flyMany(logbook, quad, pack, 8);
    const second = await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'inspection', note: 'second' });
    await flyMany(logbook, quad, pack, 2);
    expect((await logbook.aircraftHistory(quad))!.totals.flightsSinceInspection).toBe(2);
    await logbook.deleteMaintenanceEntry(second);
    expect((await logbook.aircraftHistory(quad))!.totals.flightsSinceInspection).toBe(10);
  });

  it('deleting the only Inspection counts from when the aircraft was added again', async () => {
    const { logbook, quad, pack } = await setup();
    await flyMany(logbook, quad, pack, 26);
    const id = await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'inspection', note: '' });
    expect(await dueNames(logbook)).toEqual([]);
    await logbook.deleteMaintenanceEntry(id);
    expect(await dueNames(logbook)).toHaveLength(1);
  });

  it('a backdated Inspection counts the flights after its date', async () => {
    const { logbook, quad, pack } = await setup();
    await flyMany(logbook, quad, pack, 2); // 1 Nov
    on('2026-11-05T12:00:00Z');
    await flyMany(logbook, quad, pack, 3);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-03', kind: 'inspection', note: 'late entry' });
    expect((await logbook.aircraftHistory(quad))!.totals.flightsSinceInspection).toBe(3);
  });

  it('never shows for a retired aircraft, and sits between Retire? hints and pack reminders', async () => {
    const { logbook, quad, pack } = await setup();
    await flyMany(logbook, quad, pack, 25);
    await logbook.addPacks({ count: 1 }); // a second pack
    on('2026-11-20T12:00:00Z'); // the charged pack has now waited more than three days
    const kinds = (await logbook.needsAttention()).map((i) => i.kind);
    expect(kinds).toEqual(['inspection-due', 'pack-reminder']);
    await logbook.setAircraftRetired(quad, true);
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['pack-reminder']);
  });

  it('orders several aircraft A to Z', async () => {
    const { logbook, quad, pack } = await setup();
    const avata = await logbook.addAircraft({ name: 'Avata', kind: 'camera' });
    await logbook.setAircraftFits(avata, [pack]);
    await flyMany(logbook, quad, pack, 25);
    await flyMany(logbook, avata, pack, 25);
    expect((await dueNames(logbook)).map((i) => (i.kind === 'inspection-due' ? i.name : ''))).toEqual(['Avata', 'Nazgul']);
  });
});

describe('aircraft totals and timeline', () => {
  it('totals flights and airtime, and lists crashed flights with entries, newest first', async () => {
    const { logbook, quad, pack } = await setup();
    await fly(logbook, quad, pack); // 1 Nov
    on('2026-11-03T12:00:00Z');
    const crash = await fly(logbook, quad, pack, true);
    on('2026-11-04T12:00:00Z');
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-04', kind: 'repair', note: 'New arm', flightId: crash });
    const history = (await logbook.aircraftHistory(quad))!;
    expect(history.totals).toMatchObject({ flights: 2, airtimeSeconds: 2 * 5 * 60, flightsSinceInspection: 2 });
    expect(history.timeline.map((t) => t.type)).toEqual(['entry', 'crash']);
    const crashRow = history.timeline[1];
    expect(crashRow.type === 'crash' && crashRow.repairs.map((r) => r.note)).toEqual(['New arm']);
    expect(crashRow.type === 'crash' && crashRow.flightId).toBe(crash);
    expect(crashRow.type === 'crash' && crashRow.date).toBe('2026-11-03');
  });

  it('is undefined for an aircraft or gear that does not exist', async () => {
    const { logbook } = await setup();
    expect(await logbook.aircraftHistory(404)).toBeUndefined();
    expect(await logbook.gearHistory(404)).toBeUndefined();
  });
});

describe('crash checks cleared by a linked entry', () => {
  it('a linked entry clears that crash from the aircraft check; deleting it brings the check back', async () => {
    const { logbook, quad, pack } = await setup();
    const first = await fly(logbook, quad, pack, true);
    const second = await fly(logbook, quad, pack, true);
    expect((await logbook.aircraft(quad))?.crashChecks).toBe(2);

    const entry = await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'repair', note: 'Arm', flightId: first });
    expect((await logbook.aircraft(quad))?.crashChecks).toBe(1);
    expect((await logbook.crashMarks(quad, pack)).aircraft).toBe(1);
    expect((await logbook.needsAttention()).find((i) => i.kind === 'aircraft-crash-check')).toMatchObject({ crashes: 1 });

    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'inspection', note: 'checked', flightId: second });
    expect((await logbook.aircraft(quad))?.crashChecks).toBe(0);
    expect((await logbook.needsAttention()).some((i) => i.kind === 'aircraft-crash-check')).toBe(false);

    await logbook.deleteMaintenanceEntry(entry);
    expect((await logbook.aircraft(quad))?.crashChecks).toBe(1);
  });

  it('leaves the pack check alone', async () => {
    const { logbook, quad, pack } = await setup();
    const crash = await fly(logbook, quad, pack, true);
    await logbook.addMaintenanceEntry({ aircraftId: quad }, { date: '2026-11-01', kind: 'repair', note: '', flightId: crash });
    expect((await logbook.pack(pack))?.crashChecks).toBe(1);
  });

  it('links only to a crashed flight of that aircraft', async () => {
    const { logbook, quad, pack } = await setup();
    const cam = await logbook.addAircraft({ name: 'Mavic', kind: 'camera' });
    await logbook.setAircraftFits(cam, [pack]);
    const clean = await fly(logbook, quad, pack);
    const crash = await fly(logbook, quad, pack, true);
    const entry = { date: '2026-11-01', kind: 'repair', note: '' } as const;
    await expect(logbook.addMaintenanceEntry({ aircraftId: quad }, { ...entry, flightId: clean })).rejects.toThrow(/crash/i);
    await expect(logbook.addMaintenanceEntry({ aircraftId: cam }, { ...entry, flightId: crash })).rejects.toThrow(/crash/i);
    await expect(logbook.addMaintenanceEntry({ aircraftId: quad }, { ...entry, flightId: 999 })).rejects.toThrow(/crash/i);
  });
});
