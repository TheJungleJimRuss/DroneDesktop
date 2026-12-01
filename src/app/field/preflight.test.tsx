// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from '../../logbook';
import { LogbookContext } from '../logbook-context';
import { Fly } from '../screens/Fly';
import { route } from '../router';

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

/** A running session with one Charged pack that fits the only aircraft, shown on Fly. */
async function flyReady() {
  route.value = { tab: 'fly', rest: [] };
  logbook = await openLogbook({ name: `test-preflight-ui-${++dbCount}`, clock, storage: null });
  const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const [pack] = await logbook.addPacks({ count: 1, fits: [aircraft] });
  await logbook.setPackState(pack, 'charged');
  await logbook.startSession({ spotId: await logbook.addSpot({ name: 'Back field' }) });
  render(
    <LogbookContext.Provider value={logbook}>
      <Fly />
    </LogbookContext.Provider>,
  );
  await screen.findByRole('region', { name: 'Start a flight' });
}

const startButton = () => within(screen.getByRole('region', { name: 'Start a flight' })).getByRole('button', { name: 'Start' });

describe('the preflight gate', () => {
  it('opens the checklist on the first Start and lets Start anyway through, recording a skipped check', async () => {
    await flyReady();
    fireEvent.click(startButton());
    const sheet = await screen.findByRole('dialog', { name: 'Preflight checklist' });
    expect(await within(sheet).findAllByRole('checkbox')).toHaveLength(8);
    expect(within(sheet).queryByRole('button', { name: 'Done · Start' })).toBeNull();

    fireEvent.click(within(sheet).getByRole('button', { name: 'Start anyway' }));
    await screen.findByRole('region', { name: 'Running flight' });
    expect((await logbook.fieldState()).flight).toBeDefined();
    const session = (await logbook.fieldState()).session!;
    expect(await logbook.preflightStatus(session.id)).toBe('skipped');
    expect(session.preflight?.passed).toBe(true);
  });

  it('offers Done · Start once every item is ticked and records a done check', async () => {
    await flyReady();
    fireEvent.click(startButton());
    const sheet = await screen.findByRole('dialog', { name: 'Preflight checklist' });
    const boxes = await within(sheet).findAllByRole('checkbox');
    for (const box of boxes) fireEvent.click(box);
    const done = await within(sheet).findByRole('button', { name: 'Done · Start' });
    expect(within(sheet).getByRole('button', { name: 'Start anyway' })).toBeDefined();
    fireEvent.click(done);
    await screen.findByRole('region', { name: 'Running flight' });
    const session = (await logbook.fieldState()).session!;
    expect(await logbook.preflightStatus(session.id)).toBe('done');
  });

  it('makes later Starts one tap and keeps a Checklist chip with the count', async () => {
    await flyReady();
    fireEvent.click(startButton());
    const sheet = await screen.findByRole('dialog', { name: 'Preflight checklist' });
    fireEvent.click((await within(sheet).findAllByRole('checkbox'))[0]);
    fireEvent.click(within(sheet).getByRole('button', { name: 'Start anyway' }));
    await screen.findByRole('region', { name: 'Running flight' });
    expect(await screen.findByRole('button', { name: 'Checklist 1/8' })).toBeDefined();

    await logbook.stopFlight({});
    await screen.findByRole('region', { name: 'Start a flight' });
    fireEvent.click(startButton());
    // no checklist this time: the flight just starts
    await screen.findByRole('region', { name: 'Running flight' });
    expect(screen.queryByRole('dialog', { name: 'Preflight checklist' })).toBeNull();
  });
});
