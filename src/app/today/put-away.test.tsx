// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from '../../logbook';
import { LogbookContext } from '../logbook-context';
import { PutAway, PutAwayLine } from './PutAway';

let logbook: Logbook;
let dbCount = 0;
let now = new Date('2026-11-30T09:00:00Z');
const clock = { now: () => now };

afterEach(async () => {
  cleanup();
  await logbook?.delete();
});

/** An ended session at Back field that flew packs 1-3 (now Used) and had one crash. */
async function ended() {
  now = new Date('2026-11-30T09:00:00Z');
  logbook = await openLogbook({ name: `test-put-away-ui-${++dbCount}`, clock, storage: null });
  const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const packs = await logbook.addPacks({ count: 3, fits: [aircraft] });
  for (const n of packs) await logbook.setPackState(n, 'charged');
  await logbook.startSession({ spotId: await logbook.addSpot({ name: 'Back field' }) });
  for (const n of packs) {
    await logbook.startFlight({ aircraftId: aircraft, packId: n });
    now = new Date(now.getTime() + 5 * 60_000);
    await logbook.stopFlight({ crash: n === 1 });
  }
  await logbook.endSession();
  render(
    <LogbookContext.Provider value={logbook}>
      <PutAwayLine />
      <PutAway />
    </LogbookContext.Provider>,
  );
}

describe('Put away', () => {
  it('shows the Today line and the rows; a switched pack goes the other way', async () => {
    await ended();
    expect(await screen.findByRole('link', { name: /Put away Back field session · 4 left/ })).toBeTruthy();
    expect(await screen.findByText('3 packs used')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pack 2' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Charge 2, store 1' }));
    await waitFor(async () => expect((await logbook.pack(2))?.chargeState).toBe('storage'));
    expect((await logbook.pack(1))?.chargeState).toBe('charged');
    expect((await logbook.pack(3))?.chargeState).toBe('charged');
    await waitFor(() => expect(screen.queryByText('3 packs used')).toBeNull());

    // a crash check cleared inline ticks its row
    fireEvent.click(screen.getByRole('button', { name: "Checked, it's fine: Nazgul" }));
    await waitFor(() => expect(screen.getByRole('link', { name: /· 2 left/ })).toBeTruthy());
  });

  it('Done for now clears the line and the list', async () => {
    await ended();
    fireEvent.click(await screen.findByRole('button', { name: 'Done for now' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: /Put away/ })).toBeNull());
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Put away' })).toBeNull());
    expect((await logbook.needsAttention()).length).toBe(2);
  });
});
