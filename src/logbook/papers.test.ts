import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from './index';

let now = new Date(2026, 10, 30, 12, 0); // local time: expiry days are local dates
const clock = { now: () => now };
let opened: Logbook[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  now = new Date(2026, 10, 30, 12, 0);
  const logbook = await openLogbook({ name: `test-papers-${++dbCount}`, clock, storage: null });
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
  const spot = await logbook.addSpot({ name: 'Back field' });
  const fria = await logbook.addSpot({ name: 'Club', fria: true });
  const module = await logbook.addGear({ name: 'Dragonlink', category: 'rid-module', serial: ' SN-77 ' });
  const packs = await logbook.addPacks({ count: 1, fits: [quad] });
  return { logbook, quad, spot, fria, module, pack: packs[0] };
}

const kinds = async (logbook: Logbook, aircraft: number, mode: 'part107' | 'recreational', spotId?: number) =>
  (await logbook.startMarks(aircraft, { mode, spotId })).map((m) => m.kind);

/** Reads flights through a backup, since screens never see raw rows. */
async function rawFlights(logbook: Logbook): Promise<Record<string, unknown>[]> {
  const doc = JSON.parse((await logbook.createBackup()).text) as { tables: { flights: Record<string, unknown>[] } };
  return doc.tables.flights.sort((a, b) => Number(a.id) - Number(b.id));
}

describe('papers', () => {
  it('saves, merges and clears fields, and refuses bad dates', async () => {
    const logbook = await fresh();
    expect(await logbook.papers()).toEqual({ trustPassed: false });
    await logbook.savePapers({ pilotName: ' Alex ', registrationNumber: 'FA123', registrationExpiresOn: '2027-01-02', trustPassed: true, trustNumber: 'T1' });
    await logbook.savePapers({ certificateNumber: 'C9', recurrentDueOn: '2028-03-04' });
    expect(await logbook.papers()).toEqual({
      pilotName: 'Alex', registrationNumber: 'FA123', registrationExpiresOn: '2027-01-02', trustPassed: true, trustNumber: 'T1',
      certificateNumber: 'C9', recurrentDueOn: '2028-03-04',
    });
    await logbook.savePapers({ trustNumber: '', registrationExpiresOn: '' });
    const papers = await logbook.papers();
    expect(papers.trustNumber).toBeUndefined();
    expect(papers.registrationExpiresOn).toBeUndefined();
    await expect(logbook.savePapers({ recurrentDueOn: 'soon' })).rejects.toThrow('not a date');
  });

  it('is part of a backup (settings table)', async () => {
    const logbook = await fresh();
    await logbook.savePapers({ pilotName: 'Alex' });
    const file = await logbook.createBackup();
    await logbook.savePapers({ pilotName: 'Someone else' });
    await logbook.restoreBackup(file.text);
    expect((await logbook.papers()).pilotName).toBe('Alex');
  });
});

describe('aircraft registration and Remote ID', () => {
  it('stores and clears a registration; an expiry needs a number', async () => {
    const { logbook, quad } = await setup();
    await logbook.setAircraftRegistration(quad, { number: ' FA9 ', expiresOn: '2027-05-06' });
    expect(await logbook.aircraft(quad)).toMatchObject({ registrationNumber: 'FA9', registrationExpiresOn: '2027-05-06' });
    await expect(logbook.setAircraftRegistration(quad, { number: '', expiresOn: '2027-05-06' })).rejects.toThrow('number');
    await logbook.setAircraftRegistration(quad, { number: '' });
    const row = await logbook.aircraft(quad);
    expect(row?.registrationNumber).toBeUndefined();
    expect(row?.registrationExpiresOn).toBeUndefined();
  });

  it('keeps a RID module serial only for the RID module category', async () => {
    const { logbook, module } = await setup();
    expect((await logbook.gear(module))?.serial).toBe('SN-77');
    await logbook.editGear(module, { serial: 'SN-78' });
    expect((await logbook.gear(module))?.serial).toBe('SN-78');
    await logbook.editGear(module, { category: 'other' });
    expect((await logbook.gear(module))?.serial).toBeUndefined();
  });

  it('moving a module to another aircraft is one pick and leaves the first without one', async () => {
    const { logbook, quad, module } = await setup();
    const cam = await logbook.addAircraft({ name: 'Mavic', kind: 'camera' });
    await logbook.setRemoteId(quad, { method: 'module', moduleId: module });
    expect((await logbook.ridModules())[0].fittedTo).toEqual({ id: quad, name: 'Nazgul' });
    await logbook.setRemoteId(cam, { method: 'module', moduleId: module });
    expect((await logbook.aircraft(quad))?.ridModuleId).toBeUndefined();
    expect((await logbook.aircraft(quad))?.ridMethod).toBe('module');
    expect((await logbook.aircraft(cam))?.ridModuleId).toBe(module);
    expect((await logbook.ridModules())[0].fittedTo).toEqual({ id: cam, name: 'Mavic' });
  });

  it('refuses a module that is not RID gear and drops the module when the method changes', async () => {
    const { logbook, quad, module } = await setup();
    const radio = await logbook.addGear({ name: 'Radio', category: 'radio' });
    await expect(logbook.setRemoteId(quad, { method: 'module', moduleId: radio })).rejects.toThrow('RID module');
    await logbook.setRemoteId(quad, { method: 'module', moduleId: module });
    await logbook.setRemoteId(quad, { method: 'standard' });
    expect(await logbook.aircraft(quad)).toMatchObject({ ridMethod: 'standard' });
    expect((await logbook.aircraft(quad))?.ridModuleId).toBeUndefined();
    await logbook.setRemoteId(quad, {});
    expect((await logbook.aircraft(quad))?.ridMethod).toBeUndefined();
  });

  it('retired modules are not offered', async () => {
    const { logbook, module } = await setup();
    await logbook.setGearRetired(module, true);
    expect(await logbook.ridModules()).toEqual([]);
  });
});

describe('Start marks', () => {
  it('Part 107 with no aircraft registration', async () => {
    const { logbook, quad, spot } = await setup();
    await logbook.setRemoteId(quad, { method: 'standard' });
    expect(await kinds(logbook, quad, 'part107', spot)).toEqual(['no-aircraft-registration']);
    await logbook.setAircraftRegistration(quad, { number: 'FA1' });
    expect(await kinds(logbook, quad, 'part107', spot)).toEqual([]);
  });

  it('Recreational with no pilot registration, not the aircraft registration', async () => {
    const { logbook, quad, spot } = await setup();
    await logbook.setRemoteId(quad, { method: 'standard' });
    await logbook.setAircraftRegistration(quad, { number: 'FA1' });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual(['no-pilot-registration']);
    await logbook.savePapers({ registrationNumber: 'P1' });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual([]);
  });

  it('no Remote ID method, then Module with none picked', async () => {
    const { logbook, quad, spot, module } = await setup();
    await logbook.savePapers({ registrationNumber: 'P1' });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual(['no-remote-id']);
    await logbook.setRemoteId(quad, { method: 'module' });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual(['module-not-picked']);
    await logbook.setRemoteId(quad, { method: 'module', moduleId: module });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual([]);
  });

  it('FRIA only marks at a spot that is not a FRIA, and not at one that is', async () => {
    const { logbook, quad, spot, fria } = await setup();
    await logbook.savePapers({ registrationNumber: 'P1' });
    await logbook.setRemoteId(quad, { method: 'fria' });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual(['fria-not-here']);
    expect(await kinds(logbook, quad, 'recreational', fria)).toEqual([]);
  });

  it('expired registration and recurrent training: the last day is still good', async () => {
    const { logbook, quad, spot } = await setup();
    await logbook.setRemoteId(quad, { method: 'standard' });
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2026-11-30' });
    await logbook.savePapers({ registrationNumber: 'P1', registrationExpiresOn: '2026-11-29', recurrentDueOn: '2026-11-30' });
    expect(await kinds(logbook, quad, 'part107', spot)).toEqual([]);
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual(['registration-expired']);
    now = new Date(2026, 11, 1, 8, 0);
    expect(await kinds(logbook, quad, 'part107', spot)).toEqual(['registration-expired', 'training-expired']);
  });

  it('recurrent training does not mark a Recreational flight', async () => {
    const { logbook, quad, spot } = await setup();
    await logbook.setRemoteId(quad, { method: 'standard' });
    await logbook.savePapers({ registrationNumber: 'P1', recurrentDueOn: '2020-01-01' });
    expect(await kinds(logbook, quad, 'recreational', spot)).toEqual([]);
  });

  it('every mark says where its fix is', async () => {
    const { logbook, quad, spot } = await setup();
    const marks = await logbook.startMarks(quad, { mode: 'part107', spotId: spot });
    expect(marks.map((m) => [m.kind, m.fix])).toEqual([['no-aircraft-registration', 'aircraft'], ['no-remote-id', 'aircraft']]);
    expect((await logbook.startMarks(quad, { mode: 'recreational', spotId: spot })).map((m) => m.fix)).toEqual(['papers', 'aircraft']);
  });
});

describe('flight snapshots', () => {
  it('records the registration and Remote ID in force at Start; later changes leave it alone', async () => {
    const { logbook, quad, spot, module, pack } = await setup();
    await logbook.savePapers({ registrationNumber: 'PILOT-1' });
    await logbook.setAircraftRegistration(quad, { number: 'AIR-1' });
    await logbook.setRemoteId(quad, { method: 'module', moduleId: module });
    await logbook.startSession({ spotId: spot, mode: 'part107' });
    await logbook.startFlight({ aircraftId: quad, packId: pack });
    await logbook.stopFlight({});

    await logbook.setAircraftRegistration(quad, { number: 'AIR-2' });
    await logbook.editGear(module, { serial: 'NEW' });
    await logbook.setRemoteId(quad, { method: 'standard' });
    await logbook.startFlight({ aircraftId: quad, packId: pack });

    const rows = await rawFlights(logbook);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ registrationNumber: 'AIR-1', ridMethod: 'module', ridModuleSerial: 'SN-77' });
    expect(rows[1]).toMatchObject({ registrationNumber: 'AIR-2', ridMethod: 'standard' });
    expect(rows[1].ridModuleSerial).toBeUndefined();
  });

  it('Recreational flights keep the pilot registration; nothing is written for what is missing', async () => {
    const { logbook, quad, spot, pack } = await setup();
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: quad, packId: pack });
    expect((await rawFlights(logbook))[0].registrationNumber).toBeUndefined();
    await logbook.stopFlight({});
    await logbook.savePapers({ registrationNumber: 'PILOT-1' });
    await logbook.startFlight({ aircraftId: quad, packId: pack });
    expect((await rawFlights(logbook))[1]).toMatchObject({ registrationNumber: 'PILOT-1' });
  });
});

describe('expiry lines', () => {
  const lines = async (logbook: Logbook) => (await logbook.needsAttention()).filter((i) => i.kind === 'expiry');

  it('appear from 30 days before, then say Expired, and use local dates', async () => {
    const { logbook, quad } = await setup();
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2026-12-30' });
    expect(await lines(logbook)).toMatchObject([{ what: 'aircraft-registration', aircraft: 'Nazgul', daysLeft: 30, expired: false }]);
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2026-12-31' });
    expect(await lines(logbook)).toEqual([]);
    now = new Date(2026, 11, 1, 23, 59);
    expect(await lines(logbook)).toMatchObject([{ daysLeft: 30 }]);
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2026-11-30' });
    expect(await lines(logbook)).toMatchObject([{ daysLeft: -1, expired: true }]);
    now = new Date(2026, 11, 3, 9, 0);
    expect(await lines(logbook)).toMatchObject([{ daysLeft: -3, expired: true }]);
  });

  it('cover pilot registration and recurrent training, soonest first', async () => {
    const { logbook, quad } = await setup();
    await logbook.savePapers({ registrationNumber: 'P1', registrationExpiresOn: '2026-12-20', recurrentDueOn: '2026-12-01' });
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2026-11-01' });
    expect((await lines(logbook)).map((i) => i.kind === 'expiry' && i.what)).toEqual(['aircraft-registration', 'recurrent-training', 'pilot-registration']);
  });

  it('need a number and a date, and retired aircraft never show', async () => {
    const { logbook, quad } = await setup();
    await logbook.savePapers({ registrationExpiresOn: '2026-12-01' });
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2026-12-01' });
    expect(await lines(logbook)).toHaveLength(1);
    await logbook.setAircraftRetired(quad, true);
    expect(await lines(logbook)).toEqual([]);
  });

  it('sit after crash checks in the needs-attention order', async () => {
    const { logbook, quad, spot, pack } = await setup();
    await logbook.savePapers({ recurrentDueOn: '2026-11-01' });
    await logbook.startSession({ spotId: spot });
    await logbook.startFlight({ aircraftId: quad, packId: pack });
    await logbook.stopFlight({ crash: true });
    expect((await logbook.needsAttention()).map((i) => i.kind)).toEqual(['aircraft-crash-check', 'pack-crash-check', 'expiry']);
  });
});

describe('papers card', () => {
  it('Recreational: pilot, registration and TRUST, with Not set for what is missing', async () => {
    const { logbook, quad } = await setup();
    let card = await logbook.papersCard('recreational', quad);
    expect(card.lines).toEqual([{ label: 'Pilot' }, { label: 'Pilot registration' }, { label: 'TRUST' }, { label: 'Remote ID' }]);
    await logbook.savePapers({ pilotName: 'Alex', registrationNumber: 'P1', registrationExpiresOn: '2020-01-01', trustPassed: true, trustNumber: 'T7' });
    await logbook.setRemoteId(quad, { method: 'fria' });
    card = await logbook.papersCard('recreational', quad);
    expect(card.aircraft).toBe('Nazgul');
    expect(card.lines).toEqual([
      { label: 'Pilot', value: 'Alex' },
      { label: 'Pilot registration', value: 'P1', detail: 'Expires 2020-01-01', expired: true },
      { label: 'TRUST', value: 'Passed · T7' },
      { label: 'Remote ID', value: 'FRIA only' },
    ]);
  });

  it('Part 107: certificate, recurrent training, the aircraft registration and the module serial', async () => {
    const { logbook, quad, module } = await setup();
    await logbook.savePapers({ pilotName: 'Alex', certificateNumber: 'C9', recurrentDueOn: '2027-03-04' });
    await logbook.setAircraftRegistration(quad, { number: 'FA1', expiresOn: '2027-01-01' });
    await logbook.setRemoteId(quad, { method: 'module', moduleId: module });
    const card = await logbook.papersCard('part107', quad);
    expect(card.lines).toEqual([
      { label: 'Pilot', value: 'Alex' },
      { label: 'Part 107 certificate', value: 'C9' },
      { label: 'Recurrent training due', value: '2027-03-04', expired: false },
      { label: 'Aircraft registration', value: 'FA1', detail: 'Expires 2027-01-01', expired: false },
      { label: 'Remote ID', value: 'Module', detail: 'Dragonlink · serial SN-77' },
    ]);
  });

  it('without an aircraft the card leaves the aircraft lines out', async () => {
    const { logbook } = await setup();
    expect((await logbook.papersCard('part107')).lines.map((l) => l.label)).toEqual(['Pilot', 'Part 107 certificate', 'Recurrent training due', 'Aircraft registration']);
  });
});
