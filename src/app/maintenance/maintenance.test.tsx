// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from '../../logbook';
import { LogbookContext } from '../logbook-context';
import { AircraftSummary, AircraftTimeline } from './Maintenance';

let logbook: Logbook;
let dbCount = 0;
const clock = { now: () => new Date('2026-11-30T09:00:00Z') };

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

async function open() {
  logbook = await openLogbook({ name: `test-maintenance-ui-${++dbCount}`, clock, storage: null });
  const id = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  render(
    <LogbookContext.Provider value={logbook}>
      <AircraftSummary id={id} />
      <AircraftTimeline id={id} />
    </LogbookContext.Provider>,
  );
  return id;
}

describe('the entry sheet', () => {
  it('Add entry saves a dated entry that appears in the timeline', async () => {
    const id = await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Add entry' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add entry' });
    expect(sheet.querySelector<HTMLInputElement>('input[type=date]')!.value).toBe('2026-11-30');
    fireEvent.click(screen.getByRole('radio', { name: 'Part swap' }));
    fireEvent.input(screen.getByLabelText(/Note/), { target: { value: 'New props' } });
    fireEvent.input(screen.getByLabelText(/Parts/), { target: { value: '4x 5in' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(async () => expect((await logbook.aircraftHistory(id))!.timeline).toHaveLength(1));
    expect(await screen.findByText('New props')).toBeTruthy();
    expect(screen.getByText('Parts: 4x 5in')).toBeTruthy();
  });

  it('Delete asks first and says what deleting an Inspection does', async () => {
    const id = await open();
    await logbook.addMaintenanceEntry({ aircraftId: id }, { date: '2026-11-29', kind: 'inspection', note: 'ok' });
    fireEvent.click(await screen.findByRole('button', { name: /Edit Inspection/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete entry' }));
    expect(screen.getByText(/count goes back/)).toBeTruthy();
    expect((await logbook.aircraftHistory(id))!.timeline).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete the entry' }));
    await waitFor(async () => expect((await logbook.aircraftHistory(id))!.timeline).toHaveLength(0));
  });
});
