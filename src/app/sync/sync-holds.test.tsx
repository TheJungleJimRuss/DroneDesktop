// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryRemoteCopy, openLogbook, type Logbook, type RemoteCopy } from '../../logbook';
import { App } from '../App';
import { LogbookContext } from '../logbook-context';
import { route } from '../router';
import { startAutoSync } from './auto-sync';
import { createSync, SyncContext, type Sync } from './sync-controller';

/** Incoming synced data waits while the pilot has something open or typed, and lands once they are done. */

const clock = { now: () => new Date('2026-12-07T09:00:00') };
let opened: Logbook[] = [];
let n = 0;
let remote: RemoteCopy;
/** Runs once, while the next sync is reading the synced copy. */
let duringRead: (() => Promise<unknown>) | undefined;
let stop: (() => void) | undefined;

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

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false })); // the Backup page asks; jsdom has none
  const shared = memoryRemoteCopy('pilot');
  duringRead = undefined;
  remote = {
    account: 'pilot',
    async read() {
      const run = duringRead;
      duringRead = undefined;
      await run?.();
      return shared.read();
    },
    write: shared.write,
  };
});

afterEach(async () => {
  stop?.();
  stop = undefined;
  cleanup();
  vi.unstubAllGlobals();
  // an apply restarts the screen: let its queries finish before their database goes
  await new Promise((resolve) => setTimeout(resolve, 50));
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function device(): Promise<Logbook> {
  const logbook = await openLogbook({ name: `test-sync-holds-${++n}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

const names = async (l: Logbook): Promise<string[]> =>
  JSON.parse((await l.createBackup()).text).tables.aircraft.map((a: { name: string }) => a.name);

/** A computer in step with a phone, showing `at`, with sync on and listening for triggers. */
async function showing(...at: [tab: 'today' | 'fly' | 'packs' | 'more', ...rest: string[]]) {
  const phone = await device();
  const aircraftId = await phone.addAircraft({ name: 'Nazgul', kind: 'fpv' });
  await phone.addPacks({ count: 1, fits: [aircraftId] });
  await phone.addSpot({ name: 'Park' });
  await phone.syncNow(remote, { device: 'phone' });
  const computer = await device();
  await computer.syncNow(remote, { device: 'computer' });
  await computer.setSyncEnabled(true);
  const session = async () => ({ account: { id: 'pilot', email: 'pilot@example.com' }, remote });
  const sync = await createSync(computer, { session, signIn: async () => true, signOut: async () => {} }, 'computer');
  // a change is synced only after a minute here, so what lands sooner landed because the input went
  stop = startAutoSync(computer, sync, {
    page: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
    network: new EventTarget(),
    online: () => true,
    delayMs: 60_000,
  });
  const [tab, ...rest] = at;
  route.value = { tab, rest };
  render(
    <LogbookContext.Provider value={computer}>
      <SyncContext.Provider value={sync}>
        <App onReload={() => {}} />
      </SyncContext.Provider>
    </LogbookContext.Provider>,
  );
  const phoneAddsMavic = async () => {
    await phone.addAircraft({ name: 'Mavic', kind: 'camera' });
    await phone.syncNow(remote, { device: 'phone' });
  };
  return { phone, computer, sync, phoneAddsMavic };
}

const input = async (label: RegExp | string) => (await screen.findByLabelText(label)) as HTMLInputElement;
const type = (field: HTMLInputElement, value: string) => fireEvent.input(field, { target: { value } });
const tap = async (name: RegExp | string) => fireEvent.click(await screen.findByRole('button', { name }));
const landed = (computer: Logbook) => waitFor(async () => expect(await names(computer)).toContain('Mavic'));

/** Syncs with newer data waiting, and says it was held and nothing moved. */
async function held(computer: Logbook, sync: Sync) {
  expect(await sync.run()).toEqual({ outcome: 'held' });
  expect(await names(computer)).toEqual(['Nazgul']);
}

describe("Restore's file picker", () => {
  /** The picker open on the Backup page, with newer data waiting. */
  async function picking() {
    const pair = await showing('more', 'backup');
    const restore = (await screen.findByRole('button', { name: 'Restore' })) as HTMLButtonElement;
    await waitFor(() => expect(restore.disabled).toBe(false));
    fireEvent.click(restore);
    const file = await input('Backup file');
    await pair.phoneAddsMavic();
    await held(pair.computer, pair.sync);
    expect(file.isConnected).toBe(true); // the file chosen in it still arrives
    return { ...pair, file };
  }

  it('holds incoming data until it is dismissed', async () => {
    const { computer, file } = await picking();
    fireEvent(file, new Event('cancel'));
    await landed(computer);
  });

  it('holds until the chosen file has been looked at, and on while the confirmation is open', async () => {
    const { computer, sync, file } = await picking();
    const { text } = await computer.createBackup();
    fireEvent.change(file, { target: { files: [{ text: async () => text }] } });
    await screen.findByRole('dialog', { name: 'Replace everything?' });
    await held(computer, sync);
    await tap('Cancel');
    await landed(computer);
  });

  it('lets go when the file turns out to be unreadable', async () => {
    const { computer, file } = await picking();
    fireEvent.change(file, { target: { files: [{ text: async () => 'not a backup' }] } });
    await screen.findByRole('alert');
    await landed(computer);
  });
});

describe('an open sheet', () => {
  it('holds incoming data, keeps what was typed, and takes it once closed', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'backup');
    await tap('Export flights');
    const from = await input(/^From/);
    type(from, '2026-01-01');
    await phoneAddsMavic();
    await held(computer, sync);
    expect(from.isConnected).toBe(true);
    expect(from.value).toBe('2026-01-01');
    await tap('Cancel');
    await landed(computer);
  });

  it('holds when it was opened while the sync was already reading', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'backup');
    await screen.findByRole('button', { name: 'Export flights' });
    await phoneAddsMavic();
    duringRead = async () => {
      await tap('Export flights');
      await screen.findByRole('dialog');
    };
    await held(computer, sync);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('holds for the full-screen Papers card too', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'papers');
    await tap('Show Papers card');
    await screen.findByRole('dialog', { name: 'Papers card' });
    await phoneAddsMavic();
    await held(computer, sync);
    await tap('Close');
    await landed(computer);
  });
});

describe('an inline form with unsaved input', () => {
  const leave = () => void (route.value = { tab: 'today', rest: [] });

  interface Case {
    form: string;
    at: Parameters<typeof showing>;
    /** Types something and returns how the pilot gets rid of it again without saving. */
    fill(): Promise<() => unknown>;
  }

  const typing = (label: RegExp | string, value: string) => async () => {
    const field = await input(label);
    const before = field.value;
    type(field, value);
    return () => type(field, before);
  };

  const cases: Case[] = [
    { form: 'Papers', at: ['more', 'papers'], fill: typing(/^Name/, 'A. Pi') },
    { form: 'aircraft registration', at: ['more', 'gear', 'aircraft', '1'], fill: typing(/^Aircraft registration/, 'FA3') },
    { form: 'an aircraft being edited', at: ['more', 'gear', 'aircraft', '1'], fill: typing(/^Name/, 'Nazg') },
    { form: 'new gear', at: ['more', 'gear', 'new-gear'], fill: async () => (type(await input(/^Name/), 'Radio'), leave) },
    { form: 'a spot being edited', at: ['more', 'spots', '1'], fill: typing(/^Name/, 'Par') },
    { form: 'new packs', at: ['packs', 'new'], fill: async () => (await tap('More'), () => tap('Fewer')) },
    { form: "a pack's capacity", at: ['packs', '1'], fill: typing('Capacity in mAh', '13') },
    { form: 'a new checklist item', at: ['more', 'checklists'], fill: typing('New Recreational item', 'Prop') },
    {
      form: 'a checklist item being reworded',
      at: ['more', 'checklists'],
      fill: async () => {
        // each mode's list has an Item 1
        const [first] = (await screen.findAllByLabelText('Item 1')) as HTMLInputElement[];
        const before = first.value;
        type(first, 'Reworded');
        return () => type(first, before);
      },
    },
    { form: 'a new spot on Fly', at: ['fly'], fill: typing('Spot name', 'Fie') },
    {
      form: 'session setup on Fly',
      at: ['fly'],
      fill: async () => {
        fireEvent.click(await input('Part 107'));
        return async () => fireEvent.click(await input('Recreational'));
      },
    },
  ];

  it.each(cases)('holds incoming data under $form until it is gone', async ({ at, fill }) => {
    const { computer, sync, phoneAddsMavic } = await showing(...at);
    const undo = await fill();
    await phoneAddsMavic();
    await held(computer, sync);
    await undo();
    await landed(computer);
  });

  it('holds when typing started while the sync was already reading', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'papers');
    const name = await input(/^Name/);
    await phoneAddsMavic();
    duringRead = async () => void type(name, 'A. Pi');
    await held(computer, sync);
    expect(name.isConnected).toBe(true);
    expect(name.value).toBe('A. Pi');
  });

  it('lets go once saved, which then makes it a choice between the two', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'papers');
    type(await input(/^Name/), 'A. Pilot');
    await phoneAddsMavic();
    await held(computer, sync);
    await tap('Save papers');
    await waitFor(() => expect(sync.last.value?.outcome).toBe('conflict'));
    expect((await computer.papers()).pilotName).toBe('A. Pilot');
  });
});

describe('nothing left to lose', () => {
  const untouched: [string, Parameters<typeof showing>, RegExp | string][] = [
    ['Papers', ['more', 'papers'], /^Name/],
    ['an aircraft', ['more', 'gear', 'aircraft', '1'], /^Aircraft registration/],
    ['new gear', ['more', 'gear', 'new-gear'], /^Name/],
    ['a spot', ['more', 'spots', '1'], /^Name/],
    ['new packs', ['packs', 'new'], /^Capacity/],
    ['a pack', ['packs', '1'], 'Capacity in mAh'],
    ['Checklists', ['more', 'checklists'], 'New Recreational item'],
    ['Fly', ['fly'], 'Spot name'],
  ];

  it.each(untouched)('takes incoming data under %s left untouched', async (_, at, shows) => {
    const { sync, phoneAddsMavic } = await showing(...at);
    await screen.findByLabelText(shows);
    await phoneAddsMavic();
    expect(await sync.run()).toEqual({ outcome: 'applied' });
  });

  /**
   * After a save that stays on the page the held sync is tried again by itself, and as both sides have now changed
   * it asks.
   */
  const asks = (sync: Sync) => waitFor(() => expect(sync.last.value?.outcome).toBe('conflict'));

  it('lets go of a registration once updated', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'gear', 'aircraft', '1');
    type(await input(/^Aircraft registration/), 'FA3');
    await phoneAddsMavic();
    await held(computer, sync);
    await tap('Update registration');
    await asks(sync);
  });

  it('lets go of a checklist item once added', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'checklists');
    const box = await input('New Recreational item');
    type(box, 'Props');
    await phoneAddsMavic();
    await held(computer, sync);
    fireEvent.submit(box.closest('form')!);
    await asks(sync);
  });

  it('lets go of a reworded item once the box is left', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'checklists');
    const [first] = (await screen.findAllByLabelText('Item 1')) as HTMLInputElement[];
    type(first, 'Reworded');
    await phoneAddsMavic();
    await held(computer, sync);
    fireEvent.blur(first);
    await asks(sync);
  });
});

describe('another tab', () => {
  /** A second tab of the computer: its own logbook on the same database. */
  async function otherTab() {
    const tab = await openLogbook({ name: `test-sync-holds-${n}`, clock, storage: null });
    opened.push(tab);
    return tab;
  }

  it('is told not to apply while this one has a sheet open', async () => {
    const { phoneAddsMavic } = await showing('more', 'backup');
    const other = await otherTab();
    await tap('Export flights');
    await screen.findByRole('dialog');
    await phoneAddsMavic();
    expect(await other.syncNow(remote, { device: 'computer' })).toEqual({ outcome: 'held', elsewhere: true });
    await tap('Cancel');
    await waitFor(async () => expect(await other.syncNow(remote, { device: 'computer' })).not.toMatchObject({ outcome: 'held' }));
  });

  it('holding makes this one wait quietly, then take the data once it lets go', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('today');
    const release = (await otherTab()).holdIncoming();
    await phoneAddsMavic();
    const read = vi.spyOn(remote, 'read');
    expect(await sync.run()).toEqual({ outcome: 'held', elsewhere: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(read).toHaveBeenCalledTimes(1);
    release();
    await landed(computer);
  });
});

describe('a choice the pilot is answering', () => {
  it('is carried out from its own sheet', async () => {
    const { computer, sync, phoneAddsMavic } = await showing('more', 'sync');
    await computer.addAircraft({ name: 'Avata', kind: 'fpv' });
    await phoneAddsMavic();
    await tap('Sync now');
    const sheet = await screen.findByRole('dialog', { name: 'Which one to keep?' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Keep synced copy' }));
    await waitFor(async () => expect(await names(computer)).toEqual(['Nazgul', 'Mavic']));
    expect(sync.last.value).toEqual({ outcome: 'applied' });
  });

  it('keeps the safety-copy confirm working, while incoming data waits behind it', async () => {
    const { phone, computer, sync, phoneAddsMavic } = await showing('more', 'sync');
    await phoneAddsMavic();
    await sync.run(); // replaces the computer's logbook, leaving a safety copy
    await tap('Bring back');
    const sheet = await screen.findByRole('dialog', { name: 'Bring back the safety copy?' });
    await phone.addAircraft({ name: 'Avata', kind: 'fpv' });
    await phone.syncNow(remote, { device: 'phone' });
    expect(await sync.run()).toEqual({ outcome: 'held' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Bring back' }));
    await waitFor(async () => expect(await names(computer)).toEqual(['Nazgul']));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Bring back the safety copy?' })).toBeNull());
  });
});
