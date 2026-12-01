// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openLogbook, type FlightMode, type Logbook } from '../../logbook';
import { LogbookContext } from '../logbook-context';
import { StopSheet } from './StopSheet';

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

/** A running flight in a session of the given mode, with the Stop sheet open on it. */
async function stopping(mode: FlightMode) {
  now = new Date('2026-11-30T09:00:00Z');
  logbook = await openLogbook({ name: `test-stop-sheet-${++dbCount}`, clock, storage: null });
  const aircraft = await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  const [pack] = await logbook.addPacks({ count: 1, fits: [aircraft] });
  await logbook.setPackState(pack, 'charged');
  await logbook.startSession({ spotId: await logbook.addSpot({ name: 'Back field' }), mode });
  await logbook.startFlight({ aircraftId: aircraft, packId: pack });
  now = new Date('2026-11-30T09:05:00Z');
  const flight = (await logbook.fieldState()).flight!;
  render(
    <LogbookContext.Provider value={logbook}>
      <StopSheet flight={flight} onClose={() => {}} />
    </LogbookContext.Provider>,
  );
}

describe('the Pack puffed toggle', () => {
  it('flags the pack when Stop is tapped with it on', async () => {
    await stopping('recreational');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Pack puffed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(async () => expect((await logbook.fieldState()).flight).toBeUndefined());
    expect((await logbook.packList()).used[0].flag).toBe('puffed');
  });

  it('leaves the pack unflagged when it stays off', async () => {
    await stopping('recreational');
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(async () => expect((await logbook.fieldState()).flight).toBeUndefined());
    expect((await logbook.packList()).used[0].flag).toBeUndefined();
  });
});

const question = () => screen.queryByText('Anyone hurt, or over $500 damage to other property?');

describe('the Part 107 crash question', () => {
  it('appears only for a crash on a Part 107 session, with No chosen', async () => {
    await stopping('part107');
    expect(question()).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Crashed' }));
    expect(question()).not.toBeNull();
    expect((screen.getByRole('radio', { name: 'No' }) as HTMLInputElement).checked).toBe(true);
  });

  it('is never asked on a Recreational session', async () => {
    await stopping('recreational');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Crashed' }));
    expect(question()).toBeNull();
  });

  it('records Yes as a reportable accident on Today\'s list', async () => {
    await stopping('part107');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Crashed' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(async () => expect((await logbook.needsAttention()).map((i) => i.kind)).toContain('accident'));
  });

  it('a No answer, or no crash, raises no accident', async () => {
    await stopping('part107');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Crashed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(async () => expect((await logbook.needsAttention()).map((i) => i.kind)).toContain('aircraft-crash-check'));
    expect((await logbook.needsAttention()).map((i) => i.kind)).not.toContain('accident');
  });
});
