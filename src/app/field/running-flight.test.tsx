// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from '../../logbook';
import { App } from '../App';
import { LogbookContext } from '../logbook-context';
import { route } from '../router';
import { Fly } from '../screens/Fly';
import { SessionSummary } from './SessionSummary';

// Running flight motion (spec motion-polish §4): the hooks the CSS reads.

let logbook: Logbook;
let dbCount = 0;
let now = new Date('2026-11-30T09:00:00Z');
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

/** A session with a passed checklist (Start is one tap) and one Charged pack that fits the only aircraft. */
async function session() {
  now = new Date('2026-11-30T09:00:00Z');
  logbook = await openLogbook({ name: `test-running-flight-${++dbCount}`, clock, storage: null });
  const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const [pack] = await logbook.addPacks({ count: 1, fits: [aircraft] });
  await logbook.setPackState(pack, 'charged');
  const id = await logbook.startSession({ spotId: await logbook.addSpot({ name: 'Back field' }) });
  await logbook.passPreflight(id);
  return { aircraft, pack };
}

const show = (ui: preact.ComponentChild) => render(<LogbookContext.Provider value={logbook}>{ui}</LogbookContext.Provider>);

describe('Start to Stop', () => {
  it('marks Stop to crossfade from Start when Start is tapped', async () => {
    await session();
    route.value = { tab: 'fly', rest: [] };
    show(<Fly />);
    const ready = await screen.findByRole('region', { name: 'Start a flight' });
    fireEvent.click(within(ready).getByRole('button', { name: 'Start' }));
    const running = await screen.findByRole('region', { name: 'Running flight' });
    expect(within(running).getByRole('button', { name: 'Stop' }).hasAttribute('data-from-start')).toBe(true);
  });

  it('shows Stop in its own colours when Fly opens on a running flight', async () => {
    const { aircraft, pack } = await session();
    await logbook.startFlight({ aircraftId: aircraft, packId: pack });
    route.value = { tab: 'fly', rest: [] };
    show(<Fly />);
    const running = await screen.findByRole('region', { name: 'Running flight' });
    expect(within(running).getByRole('button', { name: 'Stop' }).hasAttribute('data-from-start')).toBe(false);
  });
});

describe('the recording dot', () => {
  it('sits beside the running timer, hidden from assistive tech, and not beside Ready', async () => {
    const { aircraft, pack } = await session();
    route.value = { tab: 'fly', rest: [] };
    show(<Fly />);
    const ready = await screen.findByRole('region', { name: 'Start a flight' });
    expect(within(ready).getByRole('timer').querySelector('[aria-hidden="true"]')).toBeNull();

    await logbook.startFlight({ aircraftId: aircraft, packId: pack });
    const running = await screen.findByRole('region', { name: 'Running flight' });
    const timer = within(running).getByRole('timer');
    expect(timer.querySelector('[aria-hidden="true"]')).not.toBeNull();
    // the dot adds no text: the timer still reads just the time
    expect(timer.textContent).toBe('0:00');
  });
});

describe('the running band', () => {
  it('stays to play its exit when the flight stops, then goes', async () => {
    const { aircraft, pack } = await session();
    await logbook.startFlight({ aircraftId: aircraft, packId: pack });
    route.value = { tab: 'today', rest: [] };
    show(<App onReload={() => {}} />);
    const band = await screen.findByRole('region', { name: 'Running flight' });
    expect(band.hasAttribute('data-leaving')).toBe(false);
    expect(band.querySelector('[aria-hidden="true"]')).not.toBeNull();

    await logbook.stopFlight({ crash: false, note: '' });
    await waitFor(() => expect(band.hasAttribute('data-leaving')).toBe(true));
    // jsdom has no `inert` property, so Preact sets the attribute
    expect(band.inert ?? band.hasAttribute('inert')).toBe(true);
    await waitFor(() => expect(band.isConnected).toBe(false));
  });
});

describe('the session summary', () => {
  it('numbers its lines in order for the stagger', async () => {
    const { aircraft, pack } = await session();
    await logbook.startFlight({ aircraftId: aircraft, packId: pack });
    now = new Date('2026-11-30T09:05:00Z');
    await logbook.endSession({ crash: false, note: 'windy' });
    const summary = (await logbook.pendingSummary())!;
    show(<SessionSummary summary={summary} />);
    const section = screen.getByRole('region', { name: 'Session summary' });
    const places = [...section.children].map((el) => [el.tagName, (el as HTMLElement).style.getPropertyValue('--i')]);
    expect(places).toEqual([
      ['H2', '0'],
      ['P', '1'],
      ['DL', '2'],
      ['H3', '3'], // Packs
      ['UL', '3'],
      ['H3', '4'], // Aircraft
      ['UL', '4'],
      ['H3', '5'], // Notes
      ['UL', '5'],
      ['BUTTON', '6'], // Done
    ]);
  });
});
