import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { DeviceKind, Logbook, SyncAccount, SyncChoice, SyncQuestion, SyncResult } from '../../logbook';
import { syncHeld } from './holds';
import { SignedOutError, type SyncProvider } from './provider';

/** How a run ended: what the logbook said, the synced copy couldn't be reached, or nobody is signed in. */
export type SyncRun = SyncResult | { outcome: 'failed' } | { outcome: 'signed-out' };

export const isQuestion = (run: SyncRun): run is SyncQuestion =>
  run.outcome === 'conflict' || run.outcome === 'confirm-replace' || run.outcome === 'confirm-send';

/** The app's one sync, outside any screen so that triggers and the Sync page share it. */
export interface Sync {
  /** Turned on for this device (kept across reloads). */
  readonly on: ReadonlySignal<boolean>;
  readonly busy: ReadonlySignal<boolean>;
  /** How the latest run ended; undefined before the first one since launch. */
  readonly last: ReadonlySignal<SyncRun | undefined>;
  /** The question not yet answered, if any; a try that fails or waits for a flight doesn't clear it. */
  readonly waiting: ReadonlySignal<SyncQuestion['outcome'] | undefined>;
  /** Runs in a row that couldn't reach the synced copy. */
  readonly failures: ReadonlySignal<number>;
  /** How often this device's logbook has been replaced: screens start over, so no form keeps old values. */
  readonly applied: ReadonlySignal<number>;
  /** The signed-in account as last seen (kept across reloads, so it shows offline). */
  readonly account: ReadonlySignal<SyncAccount | undefined>;
  /** Whether signing in can start at once: only when `ready` does the sign-in window open within the tap. */
  readonly signInState: ReadonlySignal<'unready' | 'preparing' | 'ready'>;
  /** Fetches what signing in needs, ahead of the tap. Resolves false if it couldn't (only logged): call again. */
  prepare(): Promise<boolean>;
  /**
   * Syncs once, after any run in progress. Does nothing when off. Never rejects for an unreachable copy. Neither this
   * nor `turnOn` replaces the logbook under an open sheet or unsaved input (`held`); `answer` is the pilot's own tap
   * on the sheet that asked, so it does, unless the sheet or input is in another tab.
   */
  run(): Promise<SyncRun | undefined>;
  /**
   * Signs in and syncs. Stays off when the result is `confirm-replace` or `confirm-send` (until `answer`) and when the
   * sign-in was closed, which resolves undefined. Call it straight from a tap, once `signInState` is `ready`.
   */
  turnOn(): Promise<SyncRun | undefined>;
  /** Syncs with the pilot's answer to a question. */
  answer(choice: SyncChoice): Promise<SyncRun>;
  /** Turns sync off and signs out. The logbook stays on the device. */
  turnOff(): Promise<void>;
}

export async function createSync(logbook: Logbook, provider: SyncProvider, device: DeviceKind): Promise<Sync> {
  const on = signal(await logbook.syncEnabled());
  const running = signal(0);
  const last = signal<SyncRun | undefined>(undefined);
  let tail: Promise<unknown> = Promise.resolve();

  /** One at a time, so a later call also sees what changed during an earlier one. */
  function queue<T>(task: () => Promise<T>): Promise<T> {
    running.value++;
    const next = tail.then(task).finally(() => running.value--);
    tail = next.catch(() => {});
    return next;
  }

  const waiting = signal<SyncQuestion['outcome'] | undefined>(undefined);
  const failures = signal(0);
  const applied = signal(0);

  let mark = await logbook.replacedMark();
  /** Counts a replacement of the logbook once, whoever made it. */
  async function noticeReplaced(): Promise<void> {
    const latest = await logbook.replacedMark();
    if (latest === mark) return;
    mark = latest;
    applied.value++;
  }

  const account = signal(await logbook.syncAccount());
  async function seeAccount(seen: SyncAccount): Promise<void> {
    // asked of the device, not of this tab's copy, which may be behind another tab
    const recorded = await logbook.syncAccount();
    if (recorded?.id !== seen.id || recorded.email !== seen.email) await logbook.setSyncAccount(seen);
    if (account.peek()?.id !== seen.id || account.peek()?.email !== seen.email) account.value = seen;
  }

  const signInState = signal<'unready' | 'preparing' | 'ready'>(provider.prepare ? 'unready' : 'ready');
  let preparing: Promise<boolean> | undefined;
  function prepare(): Promise<boolean> {
    if (signInState.peek() === 'ready') return Promise.resolve(true);
    if (preparing) return preparing;
    signInState.value = 'preparing';
    return (preparing = provider.prepare!()
      .then(
        () => true,
        (error: unknown) => (console.warn('Sign-in not ready yet', error), false),
      )
      .then((ready) => {
        preparing = undefined;
        signInState.value = ready ? 'ready' : 'unready';
        return ready;
      }));
  }

  /** `since` is the sign-out count from before the run was decided on. */
  async function syncOnce(since: number, choice?: SyncChoice): Promise<SyncRun> {
    let result: SyncRun;
    try {
      // one session for the whole run, so every read and write of it is the same account's
      const session = await provider.session();
      await seeAccount(session.account);
      result = await logbook.syncNow(session.remote, { device, choice, since, mayApply: () => choice !== undefined || !syncHeld.peek() });
    } catch (error) {
      console.warn('Sync failed', error); // offline is ordinary, so not an error
      result = { outcome: error instanceof SignedOutError ? 'signed-out' : 'failed' };
    }
    if (result.outcome === 'failed') failures.value++;
    else if (result.outcome !== 'flight-running' && result.outcome !== 'signed-out' && result.outcome !== 'stopped') {
      failures.value = 0;
      // a held answer was not carried out, so its question still waits
      if (!(choice && result.outcome === 'held')) waiting.value = isQuestion(result) ? result.outcome : undefined;
    }
    if (result.outcome === 'applied') await noticeReplaced();
    return result;
  }

  function forget(): void {
    last.value = undefined;
    waiting.value = undefined;
    failures.value = 0;
  }

  async function setOn(value: boolean): Promise<void> {
    await logbook.setSyncEnabled(value);
    on.value = value;
  }

  /** Takes up what the device now says, which another tab may have changed: on or off, and replaced data. */
  async function catchUp(): Promise<void> {
    const enabled = await logbook.syncEnabled();
    if (enabled !== on.peek()) {
      on.value = enabled;
      if (!enabled) forget();
    }
    const recorded = await logbook.syncAccount();
    if (recorded?.id !== account.peek()?.id || recorded?.email !== account.peek()?.email) account.value = recorded;
    await noticeReplaced();
  }
  // for as long as the app is open: other tabs hear that this one has something open
  effect(() => (syncHeld.value ? logbook.holdIncoming() : undefined));
  logbook.subscribe(() => void catchUp().catch((error: unknown) => console.warn('Sync state not read', error)));

  return {
    on,
    busy: computed(() => running.value > 0),
    last,
    waiting,
    failures,
    applied,
    account,
    signInState,
    prepare,

    run: () =>
      queue(async () => {
        const since = await logbook.signOutCount(); // before the check below, so no sign-out slips between
        // asked of the device, not just this tab: the pilot may have signed out in another one
        if (!on.value || !(await logbook.syncEnabled())) return undefined;
        const result = await syncOnce(since);
        if (result.outcome !== 'stopped') last.value = result;
        return result;
      }),

    async turnOn() {
      if (!(await provider.signIn())) return undefined; // first, while the tap still allows a popup
      return queue(async () => {
        const result = await syncOnce(await logbook.signOutCount());
        if (result.outcome === 'stopped') return result;
        // not before the pilot has said yes to replacing or to sending, nor with nobody signed in
        if (result.outcome !== 'confirm-replace' && result.outcome !== 'confirm-send' && result.outcome !== 'signed-out') await setOn(true);
        return (last.value = result);
      });
    },

    answer: (choice) =>
      queue(async () => {
        const result = await syncOnce(await logbook.signOutCount(), choice);
        if (result.outcome === 'sent' || result.outcome === 'applied' || result.outcome === 'nothing') await setOn(true);
        // The question still stands when the answer couldn't be carried out. Signed out is kept as `last`: the page
        // has to say how to sign in again.
        const undone = ['failed', 'flight-running', 'held', 'stopped'].includes(result.outcome);
        if (!undone) last.value = result;
        return result;
      }),

    turnOff: () =>
      queue(async () => {
        await setOn(false);
        // always written, whatever this tab last saw: it is what stops a run under way in another one
        await logbook.setSyncAccount(undefined);
        account.value = undefined;
        forget();
        await provider.signOut();
      }),
  };
}

/** Null when no provider is configured: there is no sync, and nothing about it shows. */
export const SyncContext = createContext<Sync | null>(null);
export const useSync = (): Sync | null => useContext(SyncContext);
