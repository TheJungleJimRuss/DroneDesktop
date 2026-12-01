// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from '../../logbook';
import { LogbookContext } from '../logbook-context';
import { SessionPage } from './SessionPage';

let logbook: Logbook;
let dbCount = 0;
let now = new Date('2026-11-30T09:00:00');
const clock = { now: () => now };

beforeAll(() => {
  // jsdom has no modal dialog yet: opening one just sets the attribute
  const proto = HTMLDialogElement.prototype as { showModal?: () => void };
  proto.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(async () => {
  cleanup();
  await logbook?.delete();
});

/** A session with one finished flight and one Stop missed flight, shown on its page. */
async function showSession() {
  now = new Date('2026-11-30T09:00:00');
  logbook = await openLogbook({ name: `test-flights-sheets-${++dbCount}`, clock, storage: null });
  const quad = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const packs = await logbook.addPacks({ count: 2, fits: [quad] });
  for (const n of packs) await logbook.setPackState(n, 'charged');
  const sessionId = await logbook.startSession({ spotId: await logbook.addSpot({ name: 'Back field' }) });
  await logbook.startFlight({ aircraftId: quad, packId: packs[0] });
  now = new Date('2026-11-30T09:10:00');
  await logbook.stopFlight({});
  await logbook.startFlight({ aircraftId: quad, packId: packs[1] });
  now = new Date('2026-11-30T14:00:00');
  await logbook.closeStale();
  render(
    <LogbookContext.Provider value={logbook}>
      <SessionPage id={sessionId} />
    </LogbookContext.Provider>,
  );
  await screen.findByText('Stop missed ·');
  return { sessionId, packs };
}

describe('the flight form', () => {
  it('fixes a Stop missed flight with a duration, a crash flag and a note', async () => {
    const { sessionId } = await showSession();
    fireEvent.click(screen.getByRole('button', { name: /^Fix the / }));
    const dialog = await screen.findByRole('dialog', { name: 'Fix flight' });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Duration' }));
    fireEvent.input(within(dialog).getByLabelText('Minutes'), { target: { value: '7' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Crash' }));
    fireEvent.input(within(dialog).getByLabelText(/Note/), { target: { value: 'tree' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await logbook.sessionPage(sessionId))!.totals).toMatchObject({ stopMissed: 0, crashes: 1 }));
    expect((await logbook.sessionPage(sessionId))!.flights[1]).toMatchObject({ durationSeconds: 420, note: 'tree', crash: true });
  });

  it('asks for an end time or a duration before it saves a fix', async () => {
    await showSession();
    fireEvent.click(screen.getByRole('button', { name: /^Fix the / }));
    const dialog = await screen.findByRole('dialog', { name: 'Fix flight' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByRole('alert')).toHaveProperty('textContent', 'Give an end time or a duration');
  });

  it('adds a flight with a start and an end time', async () => {
    const { sessionId } = await showSession();
    fireEvent.click(screen.getByRole('button', { name: 'Add flight' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add flight' });
    fireEvent.input(within(dialog).getByLabelText('Started'), { target: { value: '10:00' } });
    fireEvent.input(within(dialog).getByLabelText('Ended at'), { target: { value: '10:08' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await logbook.sessionPage(sessionId))!.totals.flights).toBe(3));
    expect((await logbook.sessionPage(sessionId))!.totals.seconds).toBe(600 + 480);
  });
});

describe('the delete confirm', () => {
  it('names what goes and deletes nothing until confirmed', async () => {
    const { sessionId } = await showSession();
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete session' });
    expect(dialog.textContent).toContain('2 flights');
    expect(dialog.textContent).toContain('Back field');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }));
    expect(await logbook.sessionPage(sessionId)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Delete session' }));
    const again = await screen.findByRole('dialog', { name: 'Delete session' });
    fireEvent.click(within(again).getByRole('button', { name: 'Delete session' }));
    await waitFor(async () => expect(await logbook.sessionPage(sessionId)).toBeUndefined());
  });
});
