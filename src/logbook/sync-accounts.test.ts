import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memoryRemoteCopy, openLogbook, type Logbook, type RemoteCopy, type SyncResult } from './index';

/** Switching between Google accounts: each account's synced copy is its own, and none is overwritten unasked. */

const clock = { now: () => new Date(2026, 11, 7, 9, 0) };
let opened: Logbook[] = [];
let n = 0;
let alex: RemoteCopy;
let sam: RemoteCopy;

async function device(...aircraft: string[]): Promise<Logbook> {
  const logbook = await openLogbook({ name: `test-sync-accounts-${++n}`, clock, storage: null });
  opened.push(logbook);
  for (const name of aircraft) await add(logbook, name);
  return logbook;
}

beforeEach(() => {
  alex = memoryRemoteCopy('alex');
  sam = memoryRemoteCopy('sam');
});

afterEach(async () => {
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

const add = (l: Logbook, name: string) => l.addAircraft({ name, kind: 'fpv' });
const sync = (l: Logbook, remote: RemoteCopy) => l.syncNow(remote, { device: 'computer' });
const names = async (l: Logbook): Promise<string[]> =>
  JSON.parse((await l.createBackup()).text).tables.aircraft.map((a: { name: string }) => a.name);

/** What an account's synced copy holds, as a fresh device would receive it. */
async function held(remote: RemoteCopy): Promise<string[]> {
  const fresh = await device();
  await sync(fresh, remote);
  return names(fresh);
}

async function question(run: Promise<SyncResult>) {
  const result = await run;
  if (result.outcome !== 'conflict' && result.outcome !== 'confirm-replace' && result.outcome !== 'confirm-send')
    throw new Error(`no question: ${result.outcome}`);
  return result;
}

const replace = async (l: Logbook, remote: RemoteCopy) => {
  const { revision, account } = await question(sync(l, remote));
  return l.syncNow(remote, { device: 'computer', choice: { keep: 'synced', revision, account } });
};

/** A computer synced with Alex's account, and Sam's account already holding another logbook. */
async function alexAndSam() {
  await sync(await device('Sam quad'), sam);
  const computer = await device('Alex quad');
  await sync(computer, alex);
  return computer;
}

describe('signing in with a different account', () => {
  it('is a first sync: a device holding data asks before being replaced, even if unchanged', async () => {
    const computer = await alexAndSam();
    const asked = await question(sync(computer, sam));
    expect(asked).toMatchObject({ outcome: 'confirm-replace', account: 'sam' });
    expect(await names(computer)).toEqual(['Alex quad']);
    expect(await held(sam)).toEqual(['Sam quad']);
  });

  it('asks, rather than reporting a conflict or sending, when the revisions happen to match', async () => {
    const computer = await alexAndSam();
    await add(computer, 'Unsent');
    expect((await question(sync(computer, sam))).outcome).toBe('confirm-replace');
    expect(await held(sam)).toEqual(['Sam quad']);
  });

  it("does not count the other account's last sync as this one's", async () => {
    const computer = await alexAndSam();
    expect(await computer.syncStatus('alex')).toHaveProperty('lastSyncAt');
    expect(await computer.syncStatus('sam')).toEqual({});
  });

  it("does nothing with an answer given for another account's copy", async () => {
    const computer = await alexAndSam();
    const { revision } = await question(sync(computer, sam));
    const result = await computer.syncNow(sam, { device: 'computer', choice: { keep: 'synced', revision, account: 'alex' } });
    expect(result).toEqual({ outcome: 'stopped' });
    expect(await names(computer)).toEqual(['Alex quad']);
  });

  it('neither sends nor takes in on such an answer where no question would be asked', async () => {
    const computer = await device('Alex quad');
    const choice = { keep: 'synced', revision: 1, account: 'alex' } as const;
    expect(await computer.syncNow(sam, { device: 'computer', choice })).toEqual({ outcome: 'stopped' });
    expect(await sam.read()).toBeNull();
    await sync(await device('Sam quad'), sam);
    const empty = await device();
    expect(await empty.syncNow(sam, { device: 'computer', choice })).toEqual({ outcome: 'stopped' });
    expect(await names(empty)).toEqual([]);
  });
});

describe('a second account with no synced copy', () => {
  async function afterAlex() {
    const computer = await device('Alex quad');
    await sync(computer, alex);
    return computer;
  }

  it('is asked about before anything is sent to it, and then sent on a yes', async () => {
    const computer = await afterAlex();
    const asked = await question(sync(computer, sam));
    expect(asked).toMatchObject({ outcome: 'confirm-send', revision: 0, account: 'sam', device: { aircraft: 1 } });
    expect(await sam.read()).toBeNull();
    const choice = { keep: 'device', revision: asked.revision, account: asked.account } as const;
    expect(await computer.syncNow(sam, { device: 'computer', choice })).toEqual({ outcome: 'sent' });
    expect(await held(sam)).toEqual(['Alex quad']);
  });

  it('is asked about too when the reply to the only send to the first account was lost', async () => {
    const computer = await device('Alex quad');
    const lost: RemoteCopy = { account: 'alex', read: alex.read, write: async (copy, expected) => (await alex.write(copy, expected), Promise.reject(new Error('reply lost'))) };
    await expect(sync(computer, lost)).rejects.toThrow('reply lost');
    expect((await question(sync(computer, sam))).outcome).toBe('confirm-send');
  });

  it('is not asked about on a first sign-in, even one retried after failing', async () => {
    const computer = await device('Alex quad');
    const offline: RemoteCopy = { account: 'alex', read: alex.read, write: () => Promise.reject(new Error('offline')) };
    await expect(sync(computer, offline)).rejects.toThrow('offline');
    expect(await sync(computer, alex)).toEqual({ outcome: 'sent' });
  });

  it('gets nothing from an empty device, with no question', async () => {
    const computer = await device();
    await sync(await device('Alex quad'), alex);
    await sync(computer, alex);
    await computer.restoreBackup((await (await device()).createBackup()).text);
    expect(await sync(computer, sam)).toEqual({ outcome: 'nothing' });
    expect(await sam.read()).toBeNull();
  });
});

describe('signing out, or switching account, while a sync is under way', () => {
  const ALEX = { id: 'alex', email: 'alex@example.com' };
  const SAM = { id: 'sam', email: 'sam@example.com' };
  /** `remote`, with `then` happening while it is being read. */
  const meanwhile = (remote: RemoteCopy, then: () => Promise<unknown>): RemoteCopy => ({
    account: remote.account,
    read: async () => (await then(), remote.read()),
    write: remote.write,
  });
  /** Syncs as the app does: signed in as Alex, sync not necessarily turned on yet. */
  async function run(l: Logbook, remote: RemoteCopy) {
    await l.setSyncAccount(ALEX);
    return l.syncNow(remote, { device: 'computer', since: await l.signOutCount() });
  }

  it('goes through while the same account stays signed in', async () => {
    expect(await run(await device('Alex quad'), alex)).toEqual({ outcome: 'sent' });
  });

  it.each([
    ['signed out', async (l: Logbook) => l.setSyncAccount(undefined)],
    ['signed out and in again', async (l: Logbook) => (await l.setSyncAccount(undefined), l.setSyncAccount(ALEX))],
    ['switched account', async (l: Logbook) => l.setSyncAccount(SAM)],
  ])('sends nothing once the pilot has %s', async (_, happens) => {
    const computer = await device('Alex quad');
    expect(await run(computer, meanwhile(alex, () => happens(computer)))).toEqual({ outcome: 'stopped' });
    expect(await alex.read()).toBeNull();
  });

  it.each([
    ['signed out', undefined],
    ['switched account', SAM],
  ])('replaces nothing once the pilot has %s', async (_, now) => {
    await sync(await device('Alex quad'), alex);
    const computer = await device();
    expect(await run(computer, meanwhile(alex, () => computer.setSyncAccount(now)))).toEqual({ outcome: 'stopped' });
    expect(await names(computer)).toEqual([]);
  });
});

describe('a synced copy that is not in order', () => {
  it.each([
    ['revision', 0],
    ['revision', 1.5],
    ['revision', '1'],
    ['writtenAt', 'yesterday'],
    ['writtenAt', 7],
    ['device', 'toaster'],
    ['writer', undefined],
    ['content', undefined],
    ['content', new Uint8Array()],
  ])('is refused as unreadable and changes nothing: %s %o', async (field, value) => {
    await sync(await device('Alex quad'), alex);
    const bad = { ...(await alex.read())!, [field]: value };
    let writes = 0;
    const remote: RemoteCopy = { account: 'alex', read: async () => bad, write: async () => (writes++, true) };
    const computer = await device('Mine');
    expect(await sync(computer, remote)).toEqual({ outcome: 'refused', reason: 'corrupt' });
    expect(await names(computer)).toEqual(['Mine']);
    expect(await computer.syncStatus()).toEqual({});
    expect(writes).toBe(0);
  });
});

describe('going back to the first account', () => {
  it("never sends the second account's logbook over the first one's copy", async () => {
    const computer = await alexAndSam();
    expect(await replace(computer, sam)).toEqual({ outcome: 'applied' });
    expect((await question(sync(computer, alex))).outcome).toBe('confirm-replace');
    expect(await held(alex)).toEqual(['Alex quad']);
  });

  it('asks too after the two were found to hold the same, and changes were then made', async () => {
    const computer = await alexAndSam();
    const twin = memoryRemoteCopy('twin');
    await sync(await device('Alex quad'), twin);
    await sync(computer, twin);
    await add(computer, 'Twin only');
    await sync(computer, twin);
    expect((await question(sync(computer, alex))).outcome).toBe('confirm-replace');
    expect(await held(alex)).toEqual(['Alex quad']);
  });

  it('asks after sending to a second account that had no copy and changing there', async () => {
    const computer = await device('Alex quad');
    await sync(computer, alex);
    const { revision, account } = await question(sync(computer, sam));
    expect(await computer.syncNow(sam, { device: 'computer', choice: { keep: 'device', revision, account } })).toEqual({ outcome: 'sent' });
    await add(computer, 'Sam only');
    await sync(computer, sam);
    expect((await question(sync(computer, alex))).outcome).toBe('confirm-replace');
    expect(await held(alex)).toEqual(['Alex quad']);
  });

  it('simply carries on when the second account was never synced with', async () => {
    const computer = await alexAndSam();
    await question(sync(computer, sam)); // and the pilot cancels
    await add(computer, 'Later');
    expect(await sync(computer, alex)).toEqual({ outcome: 'sent' });
  });
});

describe('a write whose reply never arrived', () => {
  const lossy = (remote: RemoteCopy): RemoteCopy => ({
    account: remote.account,
    read: () => remote.read(),
    write: async (copy, expected) => {
      await remote.write(copy, expected);
      throw new Error('reply lost');
    },
  });

  it("is still known as this device's own after another account was only tried", async () => {
    const computer = await alexAndSam();
    await add(computer, 'Second');
    await expect(sync(computer, lossy(alex))).rejects.toThrow('reply lost');
    await question(sync(computer, sam));
    await add(computer, 'Third');
    expect(await sync(computer, alex)).toEqual({ outcome: 'sent' });
  });

  it('is not claimed once the device has synced with another account since', async () => {
    const computer = await alexAndSam();
    await add(computer, 'Second');
    await expect(sync(computer, lossy(alex))).rejects.toThrow('reply lost');
    await replace(computer, sam);
    expect((await question(sync(computer, alex))).outcome).toBe('confirm-replace');
    expect(await held(alex)).toEqual(['Alex quad', 'Second']);
  });
});

describe('the recorded account', () => {
  it('stays on the device: not in a backup, and a restore or a sync leaves it', async () => {
    const computer = await device('Alex quad');
    const { text } = await computer.createBackup();
    await computer.setSyncAccount({ id: 'alex', email: 'alex@example.com' });
    expect((await computer.createBackup()).text).not.toContain('alex@example.com');
    await computer.restoreBackup(text);
    expect(await computer.syncAccount()).toEqual({ id: 'alex', email: 'alex@example.com' });
    await sync(computer, alex);
    const other = await device();
    await sync(other, alex);
    expect(await other.syncAccount()).toBeUndefined();
  });

  it('can be forgotten', async () => {
    const computer = await device();
    await computer.setSyncAccount({ id: 'alex', email: 'alex@example.com' });
    await computer.setSyncAccount(undefined);
    expect(await computer.syncAccount()).toBeUndefined();
  });
});
