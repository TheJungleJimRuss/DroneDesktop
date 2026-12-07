import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLogbook, type Logbook, type SyncedCopy } from '../../logbook';
import { firebaseProvider } from './firebase-provider';
import type { FirebaseSdk } from './firebase-sdk';
import { PopupBlockedError, SignedOutError } from './provider';

/** The provider over an in-memory stand-in for the Firebase SDK: nothing here reaches Firebase. */
const fake = vi.hoisted(() => {
  const state = {
    /** The session the browser kept; it shows only once the auth state is ready. */
    saved: null as { uid: string; email: string } | null,
    docs: new Map<string, Record<string, unknown>>(),
    popups: 0,
    popup: async (): Promise<void> => {},
    /** Awaited by every call that would use the network. */
    network: async (): Promise<void> => {},
    /** Loading the helper the sign-in window needs. */
    helper: async (): Promise<void> => {},
    resolver: undefined as { _shouldInitProactively?: boolean; _initialize(auth: unknown): Promise<void> } | undefined,
  };
  const auth = {
    currentUser: null as { uid: string; email: string } | null,
    async authStateReady() {
      // as the SDK does: a resolver that wants its helper early holds up restoring the session
      if (state.resolver?._shouldInitProactively) await state.resolver._initialize(auth);
      await state.network();
      auth.currentUser = state.saved;
    },
  };
  return { state, auth };
});

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/auth', () => ({
  initializeAuth: (_app: unknown, options: { popupRedirectResolver: new () => NonNullable<typeof fake.state.resolver> }) => {
    fake.state.resolver = new options.popupRedirectResolver();
    return fake.auth;
  },
  indexedDBLocalPersistence: {},
  browserLocalPersistence: {},
  browserPopupRedirectResolver: class {
    _initialize() {
      return fake.state.helper();
    }
  },
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  signInWithPopup: () => {
    fake.state.popups++;
    return fake.state.popup();
  },
  signOut: async () => {
    await fake.state.network();
    fake.state.saved = fake.auth.currentUser = null;
  },
}));
vi.mock('firebase/firestore/lite', () => {
  class Bytes {
    constructor(private bytes: Uint8Array) {}
    static fromUint8Array = (bytes: Uint8Array) => new Bytes(bytes.slice());
    toUint8Array = () => this.bytes.slice();
  }
  const snapshot = (path: string) => {
    const data = fake.state.docs.get(path);
    return { exists: () => data !== undefined, data: () => data };
  };
  return {
    Bytes,
    getFirestore: () => ({}),
    doc: (_db: unknown, collection: string, id: string) => `${collection}/${id}`,
    getDoc: async (path: string) => {
      await fake.state.network();
      return snapshot(path);
    },
    runTransaction: async (_db: unknown, update: (tx: unknown) => Promise<unknown>) => {
      await fake.state.network();
      return update({ get: async (path: string) => snapshot(path), set: (path: string, data: Record<string, unknown>) => fake.state.docs.set(path, data) });
    },
  };
});

const ALEX = { uid: 'alex', email: 'alex@example.com' };
const SAM = { uid: 'sam', email: 'sam@example.com' };
const load = (): Promise<FirebaseSdk> => import('./firebase-sdk').then((m) => m.createSdk());
const provider = (timeoutMs = 1000) => firebaseProvider(load, timeoutMs);
const signedInAs = (user: typeof ALEX | null) => (fake.state.saved = fake.auth.currentUser = user);
const hang = () => (fake.state.network = () => new Promise<void>(() => {}));
const copy = (revision: number): SyncedCopy => ({ revision, writtenAt: '2026-12-07T09:00:00.000Z', device: 'phone', writer: 'w1', content: new Uint8Array([1, 2, 3]) });

beforeEach(() => {
  fake.state.saved = fake.auth.currentUser = null;
  fake.state.docs.clear();
  fake.state.popups = 0;
  fake.state.popup = async () => void signedInAs(ALEX);
  fake.state.network = async () => {};
  fake.state.helper = async () => {};
});

describe('the synced copy', () => {
  it("is one document per account, written only over the expected revision", async () => {
    signedInAs(ALEX);
    const { account, remote } = await provider().session();
    expect(account).toEqual({ id: 'alex', email: 'alex@example.com' });
    expect(remote.account).toBe('alex');
    expect(await remote.read()).toBeNull();

    expect(await remote.write(copy(1), null)).toBe(true);
    expect(await remote.read()).toEqual(copy(1));
    expect([...fake.state.docs.keys()]).toEqual(['logbooks/alex']);
    expect(Object.keys(fake.state.docs.get('logbooks/alex')!).sort()).toEqual(['content', 'device', 'revision', 'writer', 'writtenAt']);

    expect(await remote.write(copy(2), null)).toBe(false);
    expect(await remote.write(copy(3), 2)).toBe(false);
    expect((await remote.read())!.revision).toBe(1);
    expect(await remote.write(copy(2), 1)).toBe(true);
  });

  it.each([
    ['revision', '2'],
    ['writtenAt', 'yesterday'],
    ['device', 'tablet'],
    ['writer', 7],
    ['content', 'not bytes'],
  ])('is refused, changing nothing, when its %s is malformed', async (field, value) => {
    signedInAs(ALEX);
    const logbook = await openLogbook({ name: `test-firebase-bad-${field}`, clock: { now: () => new Date('2026-12-07T09:00:00') }, storage: null });
    await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    const { remote } = await provider().session();
    await logbook.syncNow(remote, { device: 'phone' });
    const bad = { ...fake.state.docs.get('logbooks/alex')!, [field]: value };
    fake.state.docs.set('logbooks/alex', bad);
    await logbook.addAircraft({ name: 'Mavic', kind: 'fpv' });

    expect(await logbook.syncNow(remote, { device: 'phone' })).toEqual({ outcome: 'refused', reason: 'corrupt' });
    expect(fake.state.docs.get('logbooks/alex')).toBe(bad);
    await logbook.delete();
  });

  it('stays bound to its account when someone else signs in meanwhile', async () => {
    signedInAs(ALEX);
    const sync = provider();
    const { remote } = await sync.session();
    signedInAs(SAM);
    await expect(remote.read()).rejects.toThrow(SignedOutError);
    await expect(remote.write(copy(1), null)).rejects.toThrow(SignedOutError);
    expect(fake.state.docs.size).toBe(0);
    expect((await sync.session()).remote.account).toBe('sam');
  });
});

describe('the session', () => {
  it('is the one the browser kept, once restored', async () => {
    fake.state.saved = ALEX; // not yet current: only `authStateReady` makes it so
    expect((await provider().session()).account.id).toBe('alex');
  });

  it("is restored even while the sign-in window's helper can't be reached", async () => {
    fake.state.saved = ALEX;
    fake.state.helper = () => new Promise<void>(() => {});
    expect((await provider(20).session()).account.id).toBe('alex');
  });

  it('is a distinct failure when nobody is signed in', async () => {
    await expect(provider().session()).rejects.toThrow(SignedOutError);
  });

  it('ends on sign-out', async () => {
    signedInAs(ALEX);
    const sync = provider();
    await sync.signOut();
    await expect(sync.session()).rejects.toThrow(SignedOutError);
  });
});

describe('signing in', () => {
  it('opens the popup within the tap once prepared', async () => {
    const sync = provider();
    await sync.prepare!();
    const result = sync.signIn();
    expect(fake.state.popups).toBe(1); // before anything was awaited
    expect(await result).toBe(true);
  });

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'])('is false when the pilot backs out (%s)', async (code) => {
    fake.state.popup = () => Promise.reject(Object.assign(new Error(code), { code }));
    expect(await provider().signIn()).toBe(false);
  });

  it('says so when the browser blocks the window', async () => {
    fake.state.popup = () => Promise.reject(Object.assign(new Error('blocked'), { code: 'auth/popup-blocked' }));
    await expect(provider().signIn()).rejects.toThrow(PopupBlockedError);
  });

  it('rejects when it fails otherwise', async () => {
    fake.state.popup = () => Promise.reject(Object.assign(new Error('no network'), { code: 'auth/network-request-failed' }));
    await expect(provider().signIn()).rejects.toThrow('no network');
  });

  it("is not ready until the window's helper has loaded", async () => {
    fake.state.helper = () => Promise.reject(new Error('helper unreachable'));
    await expect(provider().prepare!()).rejects.toThrow('helper unreachable');
    fake.state.helper = () => new Promise<void>(() => {});
    await expect(provider(20).prepare!()).rejects.toThrow(/too long/);
    fake.state.helper = async () => {};
    await provider().prepare!();
  });

  it('waits for the pilot as long as they take', async () => {
    fake.state.popup = () => new Promise((resolve) => setTimeout(resolve, 60));
    expect(await provider(20).signIn()).toBe(true);
  });
});

describe('loading the SDK', () => {
  it('happens only when something needs it', async () => {
    const loads = vi.fn(load);
    const sync = firebaseProvider(loads);
    expect(loads).not.toHaveBeenCalled();
    await sync.prepare!();
    await sync.prepare!();
    expect(loads).toHaveBeenCalledTimes(1);
  });

  it('can be tried again after failing, as when offline', async () => {
    signedInAs(ALEX);
    let offline = true;
    const sync = firebaseProvider(() => (offline ? Promise.reject(new Error('offline')) : load()), 1000);
    await expect(sync.prepare!()).rejects.toThrow('offline');
    await expect(sync.signIn()).rejects.toThrow('offline');
    offline = false;
    expect((await sync.session()).account.id).toBe('alex');
  });

  it('can be tried again after hanging', async () => {
    signedInAs(ALEX);
    let hung = true;
    const sync = firebaseProvider(() => (hung ? new Promise<FirebaseSdk>(() => {}) : load()), 20);
    await expect(sync.session()).rejects.toThrow(/too long/);
    hung = false;
    expect((await sync.session()).account.id).toBe('alex');
  });
});

describe('a call that hangs', () => {
  it('rejects: restoring the session, reading, writing and signing out', async () => {
    signedInAs(ALEX);
    const sync = provider(20);
    const { remote } = await sync.session();
    hang();
    await expect(sync.session()).rejects.toThrow(/too long/);
    await expect(remote.read()).rejects.toThrow(/too long/);
    await expect(remote.write(copy(1), null)).rejects.toThrow(/too long/);
    await expect(sync.signOut()).rejects.toThrow(/too long/);
  });

  let logbook: Logbook | undefined;
  afterEach(async () => {
    await logbook?.delete();
    logbook = undefined;
  });

  it("that was a write which then landed is still known as this device's own", async () => {
    signedInAs(ALEX);
    logbook = await openLogbook({ name: 'test-firebase-late-write', clock: { now: () => new Date('2026-12-07T09:00:00') }, storage: null });
    await logbook.addAircraft({ name: 'Nazgul', kind: 'fpv' });
    const { remote } = await provider(30).session();
    await logbook.syncNow(remote, { device: 'phone' });

    await logbook.addAircraft({ name: 'Mavic', kind: 'fpv' });
    let calls = 0;
    // the read answers; the write commits only after it has been given up on
    fake.state.network = () => new Promise((resolve) => setTimeout(resolve, ++calls === 1 ? 0 : 80));
    await expect(logbook.syncNow(remote, { device: 'phone' })).rejects.toThrow(/too long/);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(fake.state.docs.get('logbooks/alex')!.revision).toBe(2);

    fake.state.network = async () => {};
    await logbook.addAircraft({ name: 'Avata', kind: 'fpv' });
    expect(await logbook.syncNow(remote, { device: 'phone' })).toEqual({ outcome: 'sent' });
  });
});
