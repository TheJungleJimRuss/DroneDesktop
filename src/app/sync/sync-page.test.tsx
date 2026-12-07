// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryRemoteCopy, openLogbook, type Logbook, type RemoteCopy } from '../../logbook';
import { LogbookContext } from '../logbook-context';
import { More } from '../screens/More';
import { route } from '../router';
import { PopupBlockedError, SignedOutError, type SyncProvider } from './provider';
import { createSync, SyncContext, type Sync } from './sync-controller';
import { SyncPage } from './SyncPage';

const clock = { now: () => new Date('2026-12-07T09:00:00') };
let opened: Logbook[] = [];
let n = 0;
let remote: RemoteCopy;
let signedIn: boolean;
/** What the next sign-in does: false is the pilot closing the Google window. */
let accepts: boolean;
/** Who the sign-in is, and whether Google has since dropped the session. */
let who: { id: string; email: string };
let expired: boolean;
let prepared: number;
let provider: SyncProvider;
const PILOT = { id: 'pilot', email: 'pilot@example.com' };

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
  remote = memoryRemoteCopy(PILOT.id);
  signedIn = false;
  accepts = true;
  who = PILOT;
  expired = false;
  prepared = 0;
  provider = {
    prepare: async () => void prepared++,
    session: async () => {
      if (expired) throw new SignedOutError();
      return { account: who, remote };
    },
    signIn: async () => {
      if (accepts) expired = false;
      return (signedIn = accepts);
    },
    signOut: async () => void (signedIn = false),
  };
});

afterEach(async () => {
  cleanup();
  // let queries already under way finish before their database goes
  await new Promise((resolve) => setTimeout(resolve, 50));
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function device(...aircraft: string[]): Promise<Logbook> {
  const logbook = await openLogbook({ name: `test-sync-page-${++n}`, clock, storage: null });
  opened.push(logbook);
  for (const name of aircraft) await logbook.addAircraft({ name, kind: 'fpv' });
  return logbook;
}

const send = (l: Logbook) => l.syncNow(remote, { device: 'phone' });
const aircraftNames = async (l: Logbook): Promise<string[]> =>
  JSON.parse((await l.createBackup()).text).tables.aircraft.map((a: { name: string }) => a.name);

async function show(logbook: Logbook): Promise<Sync> {
  const sync = await createSync(logbook, provider, 'computer');
  render(
    <LogbookContext.Provider value={logbook}>
      <SyncContext.Provider value={sync}>
        <SyncPage />
      </SyncContext.Provider>
    </LogbookContext.Provider>,
  );
  return sync;
}

const press = (name: string | RegExp, within_: HTMLElement = document.body) => fireEvent.click(within(within_).getByRole('button', { name }));
const state = () => screen.getByRole('status').textContent;
/** Turn on sync is offered and can be pressed: ready, and nothing else under way. */
const offered = () => waitFor(() => expect((screen.getByRole('button', { name: 'Turn on sync' }) as HTMLButtonElement).disabled).toBe(false));
const turnOn = async () => {
  await offered();
  press('Turn on sync');
};

describe('turning sync on', () => {
  it('sends this device when there is no synced copy, and stays on', async () => {
    const mac = await device('Nazgul');
    await show(mac);
    expect(state()).toMatch(/^Off/);
    await turnOn();
    await screen.findByRole('button', { name: 'Sign out' });
    await waitFor(() => expect(state()).toBe('Synced.'));
    expect((await remote.read())!.device).toBe('computer');
    expect(await mac.syncEnabled()).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says it is waiting for another device when nothing has ever synced', async () => {
    await show(await device());
    await turnOn();
    await waitFor(() => expect(state()).toMatch(/Waiting for another device/));
    expect(screen.getByText(/Last sync:/).textContent).toContain('never');
  });

  it('stays off when the pilot closes the sign-in', async () => {
    const mac = await device('Nazgul');
    await show(mac);
    accepts = false;
    await turnOn();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Turn on sync' })).toHaveProperty('disabled', false));
    expect(await mac.syncEnabled()).toBe(false);
    expect(await remote.read()).toBeNull();
  });
});

describe('the replace sheet', () => {
  async function meeting() {
    await send(await device('Nazgul'));
    const mac = await device('Mavic', 'Avata');
    await show(mac);
    await turnOn();
    const dialog = await screen.findByRole('dialog', { name: "Replace this device's logbook?" });
    return { mac, dialog };
  }

  it('names the source device, date and counts, and changes nothing yet', async () => {
    const { mac, dialog } = await meeting();
    expect(dialog.textContent).toMatch(/Synced copy, sent from a phone/);
    expect(dialog.textContent).toContain('2026');
    expect(dialog.textContent).toContain('1 aircraft');
    expect(dialog.textContent).toContain('2 aircraft');
    expect(await aircraftNames(mac)).toEqual(['Mavic', 'Avata']);
    expect(await mac.syncEnabled()).toBe(false);
  });

  it('replaces on Replace, turns sync on and offers the safety copy', async () => {
    const { mac, dialog } = await meeting();
    press('Replace', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await aircraftNames(mac)).toEqual(['Nazgul']);
    expect(await mac.syncEnabled()).toBe(true);
    await screen.findByRole('button', { name: 'Bring back' });
  });

  it('says why when the synced copy can no longer be used, and stays off', async () => {
    const { mac, dialog } = await meeting();
    await remote.write({ revision: 2, writtenAt: clock.now().toISOString(), device: 'phone', writer: 'elsewhere', content: new Uint8Array([1, 2, 3]) }, 1);
    press('Replace', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(state()).toMatch(/can't be read/));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(state()).toMatch(/can't be read/);
    expect(await mac.syncEnabled()).toBe(false);
    expect(await aircraftNames(mac)).toEqual(['Mavic', 'Avata']);
  });

  it('leaves sync off and the device untouched on Cancel', async () => {
    const { mac, dialog } = await meeting();
    press('Cancel', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(signedIn).toBe(false));
    await waitFor(() => expect(state()).toMatch(/^Off/));
    expect(await mac.syncEnabled()).toBe(false);
    expect(await aircraftNames(mac)).toEqual(['Mavic', 'Avata']);
  });
});

/** A synced pair that has since both changed, with the computer's page showing and sync on. */
async function diverged() {
  const phone = await device('Nazgul');
  await send(phone);
  const mac = await device();
  await mac.syncNow(remote, { device: 'computer' });
  await mac.setSyncEnabled(true);
  await phone.addAircraft({ name: 'Mavic', kind: 'fpv' });
  await send(phone);
  await mac.addAircraft({ name: 'Avata', kind: 'fpv' });
  const sync = await show(mac);
  press('Sync now');
  const dialog = await screen.findByRole('dialog', { name: 'Which one to keep?' });
  return { phone, mac, sync, dialog };
}

describe('the which-to-keep sheet', () => {
  it('keeps this device by sending it', async () => {
    const { mac, dialog } = await diverged();
    press('Keep this device', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await remote.read())!.revision).toBe(3);
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']);
  });

  it('keeps the synced copy by applying it', async () => {
    const { mac, dialog } = await diverged();
    press('Keep synced copy', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Mavic']);
  });

  it('can be put off: nothing changes, sync pauses, and the choice can be reopened', async () => {
    const { mac, sync, dialog } = await diverged();
    press('Decide later', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(state()).toMatch(/^Paused/);
    // a later trigger changes nothing and opens nothing by itself
    expect((await sync.run())?.outcome).toBe('conflict');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await remote.read())!.revision).toBe(2);
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']);
    expect(await mac.syncEnabled()).toBe(true);
    press('Choose which to keep');
    await screen.findByRole('dialog', { name: 'Which one to keep?' });
  });

  /** The choice put off, then something that stops the next run before it can ask again. */
  async function putOffThen(obstacle: (mac: Logbook) => unknown) {
    const parts = await diverged();
    press('Decide later', parts.dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await obstacle(parts.mac);
    await parts.sync.run(); // a trigger, not a tap
    return parts;
  }

  it('keeps showing the waiting choice after a run that could not reach the copy', async () => {
    const read = remote.read;
    const { sync } = await putOffThen(() => (remote.read = () => Promise.reject(new Error('offline'))));
    expect(sync.last.value).toEqual({ outcome: 'failed' });
    expect(state()).toMatch(/^Paused: this device and the synced copy both changed/);
    press('Choose which to keep');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Couldn't sync.*connection/));
    remote.read = read;
    press('Choose which to keep');
    await screen.findByRole('dialog', { name: 'Which one to keep?' });
  });

  it('keeps showing the waiting choice while a flight runs', async () => {
    const { sync } = await putOffThen(async (mac) => {
      const [aircraft] = JSON.parse((await mac.createBackup()).text).tables.aircraft;
      const [packId] = await mac.addPacks({ count: 1, fits: [aircraft.id] });
      await mac.startSession({ spotId: await mac.addSpot({ name: 'Park' }) });
      await mac.startFlight({ aircraftId: aircraft.id, packId });
    });
    expect(sync.last.value).toEqual({ outcome: 'flight-running' });
    expect(state()).toMatch(/^Paused: this device and the synced copy both changed/);
    press('Choose which to keep');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/flight/));
  });

  it('stays open, and says so, while another tab has something unsaved', async () => {
    const { mac, sync, dialog } = await diverged();
    const other = await openLogbook({ name: `test-sync-page-${n}`, clock, storage: null });
    const release = other.holdIncoming();
    press('Keep synced copy', dialog);
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toMatch(/other tab/));
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']);
    expect(sync.waiting.value).toBe('conflict');
    release();
    press('Keep synced copy', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Mavic']);
    other.close();
  });

  it('asks again, changing nothing, when the synced copy moved meanwhile', async () => {
    const { phone, mac, dialog } = await diverged();
    await phone.addAircraft({ name: 'Tinywhoop', kind: 'fpv' });
    await send(phone);
    press('Keep this device', dialog);
    await within(dialog).findByText(/changed while you were deciding/);
    expect(dialog.textContent).toContain('3 aircraft');
    expect((await remote.read())!.revision).toBe(3);
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']);
  });

  it('stays open with a message when the synced copy cannot be reached', async () => {
    const { mac, dialog } = await diverged();
    const read = remote.read;
    remote.read = () => Promise.reject(new Error('offline'));
    press('Keep synced copy', dialog);
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toMatch(/Couldn't sync/));
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']);
    remote.read = read;
  });
});

describe('state, safety copy and signing out', () => {
  it('says when the synced copy cannot be reached', async () => {
    const mac = await device('Nazgul');
    await mac.setSyncEnabled(true);
    remote.read = () => Promise.reject(new Error('offline'));
    await show(mac);
    press('Sync now');
    await waitFor(() => expect(state()).toMatch(/^Couldn't sync/));
  });

  it('brings the safety copy back after a confirm', async () => {
    const { mac, dialog } = await diverged();
    press('Keep synced copy', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Bring back' }));
    const confirm = await screen.findByRole('dialog', { name: 'Bring back the discarded copy?' });
    expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Mavic']);
    press('Bring back', confirm);
    await waitFor(async () => expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']));
  });

  it('offers what the pilot discarded and what an update replaced, each under its own name', async () => {
    const { phone, mac, sync, dialog } = await diverged();
    press('Keep synced copy', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await phone.addAircraft({ name: 'Tinywhoop', kind: 'fpv' });
    await send(phone);
    await sync.run(); // a routine update

    const routine = await screen.findByRole('region', { name: 'Safety copy' });
    const chosen = screen.getByRole('region', { name: 'Discarded by your choice' });
    expect(within(chosen).getByRole('button', { name: 'Save as backup file' })).toBeDefined();
    expect(within(routine).getByRole('button', { name: 'Save as backup file' })).toBeDefined();

    press('Bring back', routine);
    press('Bring back', await screen.findByRole('dialog', { name: 'Bring back the safety copy?' }));
    await waitFor(async () => expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Mavic']));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    press('Bring back', screen.getByRole('region', { name: 'Discarded by your choice' }));
    press('Bring back', await screen.findByRole('dialog', { name: 'Bring back the discarded copy?' }));
    // bringing it back leaves it where it was
    await waitFor(async () => expect(await aircraftNames(mac)).toEqual(['Nazgul', 'Avata']));
  });

  it('signs out and keeps the logbook on the device', async () => {
    const mac = await device('Nazgul');
    signedIn = true;
    await mac.setSyncEnabled(true);
    await show(mac);
    press('Sign out');
    await offered();
    expect(signedIn).toBe(false);
    expect(await mac.syncEnabled()).toBe(false);
    expect(await aircraftNames(mac)).toEqual(['Nazgul']);
  });
});

describe('the account', () => {
  async function turnedOn() {
    const mac = await device('Nazgul');
    const sync = await show(mac);
    await turnOn();
    await waitFor(() => expect(state()).toBe('Synced.'));
    return { mac, sync };
  }

  it('is shown while on, and gone after signing out', async () => {
    await turnedOn();
    expect(screen.getByText(/Signed in as/).textContent).toContain(PILOT.email);
    press('Sign out');
    await offered();
    expect(screen.queryByText(/Signed in as/)).toBeNull();
  });

  it('is still shown after a reload with no connection', async () => {
    const { mac } = await turnedOn();
    cleanup();
    provider.session = () => Promise.reject(new Error('offline'));
    await show(mac);
    expect((await screen.findByText(/Signed in as/)).textContent).toContain(PILOT.email);
  });

  it('says how to sign in again when the session is gone', async () => {
    const { mac, sync } = await turnedOn();
    expired = true;
    press('Sync now');
    await waitFor(() => expect(state()).toBe("You're signed out of Google. Tap Sign out, then Turn on sync."));
    expect(sync.failures.value).toBe(0);
    expect(await mac.syncEnabled()).toBe(true);
    press('Sign out');
    await offered();
    await turnOn();
    await waitFor(() => expect(state()).toMatch(/^Synced/));
  });

  it('asks before replacing this device when a different account has a synced copy', async () => {
    const { mac } = await turnedOn();
    press('Sign out');
    await offered();
    who = { id: 'other', email: 'other@example.com' };
    remote = memoryRemoteCopy('other');
    await send(await device('Mavic'));
    await turnOn();
    await screen.findByRole('dialog', { name: "Replace this device's logbook?" });
    expect((await remote.read())!.revision).toBe(1);
    expect(await aircraftNames(mac)).toEqual(['Nazgul']);
    expect(await mac.syncEnabled()).toBe(false);
  });
});

describe('a second account with no synced copy', () => {
  const OTHER = { id: 'other', email: 'other@example.com' };

  /** Synced with the pilot's account and signed out, then signing in as an account with nothing synced. */
  async function asked() {
    const mac = await device('Nazgul');
    const sync = await show(mac);
    await turnOn();
    await waitFor(() => expect(state()).toBe('Synced.'));
    press('Sign out');
    await offered();
    who = OTHER;
    remote = memoryRemoteCopy(OTHER.id);
    await turnOn();
    const dialog = await screen.findByRole('dialog', { name: 'Send this logbook to this account?' });
    return { mac, sync, dialog };
  }

  it('names the account and sends nothing until told to', async () => {
    const { mac, dialog } = await asked();
    expect(dialog.textContent).toContain(OTHER.email);
    expect(dialog.textContent).toContain('1 aircraft');
    expect(await remote.read()).toBeNull();
    expect(await mac.syncEnabled()).toBe(false);
  });

  it('sends on Send, and turns sync on', async () => {
    const { mac, dialog } = await asked();
    press('Send', dialog);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await remote.read())!.device).toBe('computer');
    expect(await mac.syncEnabled()).toBe(true);
  });

  it('leaves sync off and signs out on Cancel', async () => {
    const { mac, dialog } = await asked();
    press('Cancel', dialog);
    await waitFor(() => expect(signedIn).toBe(false));
    await waitFor(() => expect(state()).toMatch(/^Off/));
    expect(await remote.read()).toBeNull();
    expect(await mac.syncEnabled()).toBe(false);
  });

  it('does not turn sync on, or send, when the sign-in changed before the answer', async () => {
    const { mac, dialog } = await asked();
    who = PILOT;
    remote = memoryRemoteCopy(PILOT.id);
    press('Send', dialog);
    await waitFor(() => expect(within(dialog).getByRole('alert').textContent).toMatch(/signed out or changed accounts/));
    expect(await remote.read()).toBeNull();
    expect(await mac.syncEnabled()).toBe(false);
  });
});

describe('signing out in another tab while a sync is under way', () => {
  it('sends nothing', async () => {
    const mac = await device('Nazgul');
    const sync = await createSync(mac, provider, 'computer');
    const other = await openLogbook({ name: `test-sync-page-${n}`, clock, storage: null });
    const otherSync = await createSync(other, provider, 'computer');
    const read = remote.read;
    remote.read = async () => (await otherSync.turnOff(), read());
    expect(await sync.turnOn()).toEqual({ outcome: 'stopped' });
    expect(await read()).toBeNull();
    expect(await mac.syncEnabled()).toBe(false);
    other.close();
  });
});

describe('getting ready to sign in', () => {
  afterEach(() => vi.restoreAllMocks());
  const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

  it('holds Turn on sync until ready', async () => {
    let ready!: () => void;
    provider.prepare = () => new Promise<void>((resolve) => (ready = resolve));
    await show(await device());
    await waitFor(() => expect(button('Getting ready…').disabled).toBe(true));
    ready();
    await waitFor(() => expect(button('Turn on sync').disabled).toBe(false));
  });

  it('when that failed, a tap tries again and opens nothing yet', async () => {
    let offline = true;
    provider.prepare = async () => {
      if (offline) throw new Error('offline');
    };
    await show(await device());
    await waitFor(() => expect(button('Turn on sync').disabled).toBe(false));
    await turnOn();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Couldn't sign in.*connection/));
    offline = false;
    await turnOn();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Ready. Tap Turn on sync again.'));
    expect(signedIn).toBe(false);
    await turnOn();
    await waitFor(() => expect(signedIn).toBe(true));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says when the browser blocked the sign-in window', async () => {
    provider.signIn = () => Promise.reject(new PopupBlockedError());
    await show(await device());
    await waitFor(() => expect(button('Turn on sync').disabled).toBe(false));
    await turnOn();
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('The sign-in window was blocked. Tap Turn on sync again.'));
  });

  it('starts when the page is shown, before any tap', async () => {
    await show(await device());
    await waitFor(() => expect(prepared).toBe(1));
  });

  it('waits for a connection', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await show(await device());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(prepared).toBe(0);
    online.mockReturnValue(true);
    fireEvent(window, new Event('online'));
    expect(prepared).toBe(1);
  });
});

describe('under More', () => {
  async function showMore(sync: Sync | null, logbook: Logbook, rest: string[]) {
    route.value = { tab: 'more', rest };
    render(
      <LogbookContext.Provider value={logbook}>
        <SyncContext.Provider value={sync}>
          <More />
        </SyncContext.Provider>
      </LogbookContext.Provider>,
    );
  }

  it('is hidden with no provider, even by its address', async () => {
    await showMore(null, await device(), ['sync']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('More');
    expect(screen.queryByRole('link', { name: /Sync/ })).toBeNull();
  });

  it('is listed when there is one', async () => {
    const mac = await device();
    await showMore(await createSync(mac, provider, 'computer'), mac, []);
    expect(screen.getByRole('link', { name: /^Sync/ }).getAttribute('href')).toBe('#/more/sync');
  });
});
