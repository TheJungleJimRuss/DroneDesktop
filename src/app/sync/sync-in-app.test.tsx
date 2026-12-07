// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryRemoteCopy, openLogbook, type Logbook, type RemoteCopy } from '../../logbook';
import { App } from '../App';
import { LogbookContext } from '../logbook-context';
import { route } from '../router';
import { Today } from '../screens/Today';
import { SignedOutError } from './provider';
import { createSync, SyncContext, type Sync } from './sync-controller';

const clock = { now: () => new Date('2026-12-07T09:00:00') };
let opened: Logbook[] = [];
let n = 0;
let remote: RemoteCopy;
let reachable: boolean;

beforeAll(() => {
  // jsdom has no modal dialog yet: opening one just sets the attribute
  const proto = HTMLDialogElement.prototype as { showModal?: () => void };
  proto.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
});

beforeEach(() => {
  const shared = memoryRemoteCopy('pilot');
  reachable = true;
  remote = { account: 'pilot', read: async () => (reachable ? shared.read() : Promise.reject(new Error('offline'))), write: shared.write };
});

afterEach(async () => {
  cleanup();
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

async function device(): Promise<Logbook> {
  const logbook = await openLogbook({ name: `test-sync-in-app-${++n}`, clock, storage: null });
  opened.push(logbook);
  return logbook;
}

const addAircraft = (l: Logbook, name: string) => l.addAircraft({ name, kind: 'fpv' });
const phoneSends = (phone: Logbook) => phone.syncNow(remote, { device: 'phone' });
const provider = () => ({
  session: async () => ({ account: { id: 'pilot', email: 'pilot@example.com' }, remote }),
  signIn: async () => true,
  signOut: async () => {},
});

/** A computer in step with a phone, with sync on. */
async function paired() {
  const phone = await device();
  await addAircraft(phone, 'Nazgul');
  await phoneSends(phone);
  const computer = await device();
  await computer.syncNow(remote, { device: 'computer' });
  await computer.setSyncEnabled(true);
  const sync = await createSync(computer, provider(), 'computer');
  return { phone, computer, sync };
}

function show(logbook: Logbook, sync: Sync | null, ui: preact.ComponentChild) {
  render(
    <LogbookContext.Provider value={logbook}>
      <SyncContext.Provider value={sync}>{ui}</SyncContext.Provider>
    </LogbookContext.Provider>,
  );
}

const line = () => screen.queryByRole('link', { name: /sync/i });
const rendered = () => screen.findByRole('heading', { name: 'Needs attention' });

describe('the Today line', () => {
  beforeEach(() => void (route.value = { tab: 'today', rest: [] }));

  it('is absent with no sync, and while all is well', async () => {
    const { computer, sync } = await paired();
    show(computer, null, <Today />);
    await rendered();
    expect(line()).toBeNull();
    cleanup();
    show(computer, sync, <Today />);
    await sync.run();
    await rendered();
    expect(line()).toBeNull();
  });

  it('says when a choice is waiting, and leads to the Sync page', async () => {
    const { phone, computer, sync } = await paired();
    await addAircraft(phone, 'Mavic');
    await phoneSends(phone);
    await addAircraft(computer, 'Avata');
    show(computer, sync, <Today />);
    await sync.run();
    const link = await screen.findByRole('link', { name: /Sync is paused.*which to keep/ });
    expect(link.getAttribute('href')).toBe('#/more/sync');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('stays quiet after one or two failures and speaks up after three', async () => {
    const { computer, sync } = await paired();
    show(computer, sync, <Today />);
    reachable = false;
    await sync.run();
    await sync.run();
    await rendered();
    expect(line()).toBeNull();
    await sync.run();
    expect(await screen.findByRole('link', { name: /Sync keeps failing/ })).toBeTruthy();
    reachable = true;
    await sync.run();
    await waitFor(() => expect(line()).toBeNull());
  });

  it('says why when the synced copy cannot be used', async () => {
    const { computer, sync } = await paired();
    await remote.write({ revision: 2, writtenAt: clock.now().toISOString(), device: 'phone', writer: 'elsewhere', content: new Uint8Array([1, 2, 3]) }, 1);
    show(computer, sync, <Today />);
    await sync.run();
    expect(await screen.findByRole('link', { name: /Sync has stopped.*can't be read/ })).toBeTruthy();
  });

  it('goes away when sync is turned off', async () => {
    const { computer, sync } = await paired();
    show(computer, sync, <Today />);
    reachable = false;
    for (let i = 0; i < 3; i++) await sync.run();
    await screen.findByRole('link', { name: /Sync keeps failing/ });
    await sync.turnOff();
    await waitFor(() => expect(line()).toBeNull());
  });
});

describe('signed out of Google', () => {
  it('says on Today that sync has stopped, from the first run', async () => {
    const { computer } = await paired();
    const gone = { ...provider(), session: () => Promise.reject(new SignedOutError()) };
    const sync = await createSync(computer, gone, 'computer');
    show(computer, sync, <Today />);
    await rendered();
    expect(await sync.run()).toEqual({ outcome: 'signed-out' });
    await waitFor(() => expect(line()?.textContent).toMatch(/Sync has stopped.*Sign in again/));
  });
});

describe('a second tab on the same device', () => {
  const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;

  async function twoTabs() {
    const { phone, computer: first, sync: firstSync } = await paired();
    const second = await openLogbook({ name: `test-sync-in-app-${n}`, clock, storage: null });
    const secondSync = await createSync(second, provider(), 'computer');
    return { phone, first, firstSync, second, secondSync };
  }

  it('starts its screen over when the other tab brought data in', async () => {
    const { phone, firstSync, second, secondSync } = await twoTabs();
    route.value = { tab: 'more', rest: ['papers'] };
    show(second, secondSync, <App onReload={() => {}} />);
    await waitFor(() => expect(field(/^Name/).value).toBe(''));
    await phone.savePapers({ pilotName: 'A. Pilot', trustPassed: false });
    await phoneSends(phone);
    await firstSync.run();
    await waitFor(() => expect(field(/^Name/).value).toBe('A. Pilot'));
    second.close();
  });

  it('turns sync off when the pilot signs out in the other tab', async () => {
    const { phone, firstSync, second, secondSync } = await twoTabs();
    await firstSync.turnOff();
    await addAircraft(phone, 'Mavic');
    await phoneSends(phone);
    expect(await secondSync.run()).toBeUndefined();
    await waitFor(() => expect(secondSync.on.value).toBe(false));
    second.close();
  });

  it('shows sync as off without being asked to sync', async () => {
    const { firstSync, second, secondSync } = await twoTabs();
    await secondSync.run();
    await firstSync.turnOff();
    await waitFor(() => expect(secondSync.on.value).toBe(false));
    expect(secondSync.last.value).toBeUndefined();
    second.close();
  });
});

describe('the Restore sheet', () => {
  const warning = /will also replace the synced copy/;

  async function choosingAFile(on: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches: false })); // the Backup page asks; jsdom has none
    const { computer, sync } = await paired();
    if (!on) await sync.turnOff();
    const { text } = await computer.createBackup();
    route.value = { tab: 'more', rest: ['backup'] };
    show(computer, sync, <App onReload={() => {}} />);
    fireEvent.change(await screen.findByLabelText('Backup file'), { target: { files: [{ text: async () => text }] } });
    return screen.findByRole('dialog', { name: 'Replace everything?' });
  }

  afterEach(() => vi.unstubAllGlobals());

  it('says the restored data will replace the synced copy too while sync is on', async () => {
    expect((await choosingAFile(true)).textContent).toMatch(warning);
  });

  it('says nothing about it while sync is off', async () => {
    expect((await choosingAFile(false)).textContent).not.toMatch(warning);
  });
});

describe('applied data', () => {
  const field = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement;

  it('shows on the open screen without a reload', async () => {
    const { phone, computer, sync } = await paired();
    route.value = { tab: 'more', rest: ['gear'] };
    show(computer, sync, <App onReload={() => {}} />);
    await screen.findByText('Nazgul');
    await addAircraft(phone, 'Mavic');
    await phoneSends(phone);
    await sync.run();
    expect(await screen.findByText('Mavic')).toBeTruthy();
  });

  /** The Papers form open on a computer whose sync is off, with a phone's copy waiting. */
  async function papersBeforeSync(ownName: string) {
    const phone = await device();
    await phone.savePapers({ pilotName: 'A. Pilot', trustPassed: false });
    await phoneSends(phone);
    const computer = await device();
    if (ownName) await computer.savePapers({ pilotName: ownName, trustPassed: false });
    const sync = await createSync(computer, provider(), 'computer');
    route.value = { tab: 'more', rest: ['papers'] };
    show(computer, sync, <App onReload={() => {}} />);
    await waitFor(() => expect(field(/^Name/).value).toBe(ownName));
    return sync;
  }

  it('shows when turning sync on brought it in', async () => {
    const sync = await papersBeforeSync('');
    expect((await sync.turnOn())?.outcome).toBe('applied');
    await waitFor(() => expect(field(/^Name/).value).toBe('A. Pilot'));
  });

  it("shows when the pilot's answer brought it in", async () => {
    const sync = await papersBeforeSync('Old Name');
    const question = await sync.turnOn();
    if (question?.outcome !== 'confirm-replace') throw new Error(`got ${question?.outcome}`);
    expect((await sync.answer({ keep: 'synced', revision: question.revision, account: question.account })).outcome).toBe('applied');
    await waitFor(() => expect(field(/^Name/).value).toBe('A. Pilot'));
  });

  it('replaces what an open form was showing, so saving it cannot undo the sync', async () => {
    const { phone, computer, sync } = await paired();
    route.value = { tab: 'more', rest: ['papers'] };
    show(computer, sync, <App onReload={() => {}} />);
    await waitFor(() => expect(field(/^Name/).value).toBe(''));
    await phone.savePapers({ pilotName: 'A. Pilot', trustPassed: false });
    await phoneSends(phone);
    await sync.run();
    await waitFor(() => expect(field(/^Name/).value).toBe('A. Pilot'));
  });
});
