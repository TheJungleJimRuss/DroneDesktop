import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { EXPORT_COLUMNS, PART_107_COLUMNS, csvField, openLogbook, type Logbook } from './index';

// Local-time constructors, so the expected times hold in any time zone.
let now = new Date(2026, 10, 30, 9, 0);
const clock = { now: () => now };
const at = (day: number, hh: number, mm = 0, ss = 0) => (now = new Date(2026, 10, day, hh, mm, ss));
let opened: Logbook[] = [];
let n = 0;

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

/** Parses CSV text (BOM and CRLF included) into rows of fields, honouring quotes. */
function parse(text: string): string[][] {
  const rows: string[][] = [[]];
  let field = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') (rows.at(-1)!.push(field), (field = ''));
    else if (c === '\r' && src[i + 1] === '\n') (rows.at(-1)!.push(field), (field = ''), rows.push([]), i++);
    else field += c;
  }
  if (field || rows.at(-1)!.length) rows.at(-1)!.push(field);
  if (rows.at(-1)!.length === 0) rows.pop();
  return rows;
}

/**
 * Nov 20: Part 107 session at Roof (LAANC, Roof survey, weather, partial checklist), the quad with a RID module,
 * two flights, the second a crash. Nov 25: a Recreational session at Back field with an awkward note.
 */
async function setup() {
  at(30, 9);
  const logbook = await openLogbook({ name: `test-export-${++n}`, clock, storage: null });
  opened.push(logbook);
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const module = await logbook.addGear({ name: 'Dronetag', category: 'rid-module', serial: 'SN-77' });
  await logbook.setRemoteId(quad, { method: 'module', moduleId: module });
  await logbook.setAircraftRegistration(quad, { number: 'FA-QUAD' });
  await logbook.savePapers({ registrationNumber: 'FA-PILOT' });
  const roof = await logbook.addSpot({ name: 'Roof' });
  const field = await logbook.addSpot({ name: 'Back field' });
  const packs = await logbook.addPacks({ count: 2, fits: [quad] });
  for (const p of packs) await logbook.setPackState(p, 'charged');

  at(20, 9, 30);
  const s107 = await logbook.startSession({
    spotId: roof,
    mode: 'part107',
    authorization: 'LAANC 1234',
    purpose: 'Acme, Inc. "roof" survey',
    weather: { wind: 'light', gusty: true, visibility: '3sm-or-more', clouds: 'clear' },
  });
  const pre = await logbook.openPreflight(s107);
  await logbook.tickPreflightItem(s107, pre.items[0].id, true);
  await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
  at(20, 9, 36, 5);
  await logbook.stopFlight({});
  at(20, 9, 40);
  await logbook.startFlight({ aircraftId: quad, packId: packs[1] });
  at(20, 9, 41, 30);
  await logbook.stopFlight({ crash: true, note: 'Clipped a branch' });
  await logbook.endSession();

  at(25, 16);
  await logbook.startSession({ spotId: field });
  await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
  at(25, 16, 5);
  await logbook.stopFlight({ note: '=SUM(A1), "wind"\nsecond line' });
  await logbook.endSession();
  return { logbook, quad, roof, field };
}

describe('csvField', () => {
  it('leaves plain text alone and quotes commas, quotes and line breaks', () => {
    expect(csvField('plain text')).toBe('plain text');
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('one\ntwo')).toBe('"one\ntwo"');
    expect(csvField('one\r\ntwo')).toBe('"one\r\ntwo"');
    expect(csvField('')).toBe('');
  });

  it('defuses text a spreadsheet would run as a formula', () => {
    expect(csvField('=1+1')).toBe("'=1+1");
    expect(csvField('+5')).toBe("'+5");
    expect(csvField('-3')).toBe("'-3");
    expect(csvField('@cmd')).toBe("'@cmd");
    expect(csvField('=A1,B1')).toBe('"\'=A1,B1"');
  });
});

describe('exportFlightsCsv', () => {
  it('writes the headers in spec order, Part 107 columns last, after a byte-order mark', async () => {
    const { logbook } = await setup();
    const { text } = await logbook.exportFlightsCsv();
    expect(text.startsWith('﻿')).toBe(true);
    expect(text.endsWith('\r\n')).toBe(true);
    expect(parse(text)[0]).toEqual([
      'Date', 'Spot', 'Mode', 'Aircraft', 'Pack', 'Start', 'Stop', 'Duration', 'Crash', 'Note', 'Checklist', 'Registration',
      'Authorization', 'Purpose or client', 'Remote ID', 'Weather',
    ]);
    expect([...EXPORT_COLUMNS, ...PART_107_COLUMNS]).toEqual(parse(text)[0]);
  });

  it('writes one row per flight, oldest first, with local times and durations', async () => {
    const { logbook } = await setup();
    const file = await logbook.exportFlightsCsv();
    const rows = parse(file.text);
    expect(file.count).toBe(3);
    expect(rows).toHaveLength(4);
    expect(rows[1].slice(0, 11)).toEqual(['2026-11-20', 'Roof', 'Part 107', 'Nazgul', '1', '09:30:00', '09:36:05', '0:06:05', 'No', '', 'partial']);
    expect(rows[2].slice(0, 11)).toEqual(['2026-11-20', 'Roof', 'Part 107', 'Nazgul', '2', '09:40:00', '09:41:30', '0:01:30', 'Yes', 'Clipped a branch', 'partial']);
    expect(rows[3].slice(0, 11)).toEqual(['2026-11-25', 'Back field', 'Recreational', 'Nazgul', '1', '16:00:00', '16:05:00', '0:05:00', 'No', "'=SUM(A1), \"wind\"\nsecond line", 'skipped']);
  });

  it('adds authorization, purpose, Remote ID from the snapshot and weather on Part 107 rows only', async () => {
    const { logbook } = await setup();
    const rows = parse((await logbook.exportFlightsCsv()).text);
    expect(rows[1].slice(12)).toEqual(['LAANC 1234', 'Acme, Inc. "roof" survey', 'Module SN-77', 'light wind, gusty; visibility 3 SM or more; clear']);
    expect(rows[3].slice(12)).toEqual(['', '', '', '']);
  });

  it('writes the registration from the flight snapshot: the aircraft\'s for Part 107, the pilot\'s for Recreational', async () => {
    const { logbook, quad } = await setup();
    await logbook.setAircraftRegistration(quad, { number: 'FA-NEW' });
    const rows = parse((await logbook.exportFlightsCsv()).text);
    expect(rows.slice(1).map((r) => r[11])).toEqual(['FA-QUAD', 'FA-QUAD', 'FA-PILOT']);
  });

  it('takes Remote ID from the flight snapshot, not the aircraft now', async () => {
    const { logbook, quad } = await setup();
    await logbook.setRemoteId(quad, { method: 'fria' });
    const rows = parse((await logbook.exportFlightsCsv()).text);
    expect(rows[1][14]).toBe('Module SN-77');
  });

  it('writes the checklist status as done, partial or skipped', async () => {
    const { logbook, field, quad } = await setup();
    at(26, 10);
    const id = await logbook.startSession({ spotId: field });
    const pre = await logbook.openPreflight(id);
    for (const item of pre.items) await logbook.tickPreflightItem(id, item.id, true);
    await logbook.startFlight({ aircraftId: quad, packId: 2 });
    at(26, 10, 3);
    await logbook.stopFlight({});
    await logbook.endSession();
    const rows = parse((await logbook.exportFlightsCsv()).text);
    expect(rows.map((r) => r[10]).slice(1)).toEqual(['partial', 'partial', 'skipped', 'done']);
  });

  it('filters by an inclusive local date range', async () => {
    const { logbook } = await setup();
    const days = async (o: Parameters<Logbook['exportFlightsCsv']>[0]) => parse((await logbook.exportFlightsCsv(o)).text).slice(1).map((r) => r[0]);
    expect(await days({ from: '2026-11-20', to: '2026-11-20' })).toEqual(['2026-11-20', '2026-11-20']);
    expect(await days({ from: '2026-11-21' })).toEqual(['2026-11-25']);
    expect(await days({ to: '2026-11-24' })).toEqual(['2026-11-20', '2026-11-20']);
    expect(await days({ from: '2026-12-01' })).toEqual([]);
  });

  it('filters by mode and drops the Part 107 columns for Recreational only', async () => {
    const { logbook } = await setup();
    const rec = await logbook.exportFlightsCsv({ mode: 'recreational' });
    expect(rec.count).toBe(1);
    expect(parse(rec.text)[0]).toEqual([...EXPORT_COLUMNS]);
    const part = await logbook.exportFlightsCsv({ mode: 'part107' });
    expect(part.count).toBe(2);
    expect(parse(part.text)[0]).toEqual([...EXPORT_COLUMNS, ...PART_107_COLUMNS]);
    expect(parse(part.text).every((r) => r[2] !== 'Recreational')).toBe(true);
  });

  it('leaves Stop and Duration empty for a running flight', async () => {
    const { logbook, quad } = await setup();
    at(27, 8);
    await logbook.startSession({ spotId: 1 });
    await logbook.startFlight({ aircraftId: quad, packId: 2 });
    const rows = parse((await logbook.exportFlightsCsv({ from: '2026-11-27' })).text);
    expect(rows[1].slice(5, 9)).toEqual(['08:00:00', '', '', 'No']);
  });

  it('names the file by the local date and exports headers alone when there are no flights', async () => {
    const { logbook } = await setup();
    const file = await logbook.exportFlightsCsv({ from: '2027-01-01' });
    expect(file.fileName).toBe('drone-logbook-flights-2026-11-25.csv');
    expect(file.count).toBe(0);
    expect(parse(file.text)).toHaveLength(1);
  });
});
