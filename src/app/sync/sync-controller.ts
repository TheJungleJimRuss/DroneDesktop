import { computed, effect, signal, type ReadonlySignal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { DeviceKind, Logbook, SyncChoice, SyncQuestion, SyncResult } from '../../logbook';
import { syncHeld } from './holds';
import type { SyncProvider } from './provider';

/** How a run ended: what the logbook said, or the synced copy couldn't be reached. */
export type SyncRun = SyncResult | { outcome: 'failed' };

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
  /**
   * Syncs once, after any run in progress. Does nothing when off. Never rejects for an unreachable copy. Neither this
   * nor `turnOn` replaces the logbook under an open sheet or unsaved input (`held`); `answer` is the pilot's own tap
   * on the sheet that asked, so it does, unless the sheet or input is in another tab.
   */
  run(): Promise<SyncRun | undefined>;
  /**
   * Signs in and syncs. Stays off when the result is `confirm-replace` (until `answer`) and when the sign-in was
   * closed, which resolves undefined. Call it straight from a tap.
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

  async function syncOnce(choice?: SyncChoice): Promise<SyncRun> {
    let result: SyncRun;
    try {
      result = await logbook.syncNow(provider.remote, { device, choice, mayApply: () => choice !== undefined || !syncHeld.peek() });
    } catch (error) {
      console.warn('Sync failed', error); // offline is ordinary, so not an error
      result = { outcome: 'failed' };
    }
    if (result.outcome === 'failed') failures.value++;
    else if (result.outcome !== 'flight-running') {
      failures.value = 0;
      // a held answer was not carried out, so its question still waits
      if (!(choice && result.outcome === 'held')) {
        waiting.value = result.outcome === 'conflict' || result.outcome === 'confirm-replace' ? result.outcome : undefined;
      }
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

    run: () =>
      queue(async () => {
        // asked of the device, not just this tab: the pilot may have signed out in another one
        if (!on.value || !(await logbook.syncEnabled())) return undefined;
        const result = await syncOnce();
        return (last.value = result);
      }),

    async turnOn() {
      if (!(await provider.signIn())) return undefined; // first, while the tap still allows a popup
      return queue(async () => {
        const result = await syncOnce();
        if (result.outcome !== 'confirm-replace') await setOn(true);
        return (last.value = result);
      });
    },

    answer: (choice) =>
      queue(async () => {
        const result = await syncOnce(choice);
        if (result.outcome === 'sent' || result.outcome === 'applied' || result.outcome === 'nothing') await setOn(true);
        // the question still stands when the answer couldn't be carried out
        if (result.outcome !== 'failed' && result.outcome !== 'flight-running' && result.outcome !== 'held') last.value = result;
        return result;
      }),

    turnOff: () =>
      queue(async () => {
        await setOn(false);
        forget();
        await provider.signOut();
      }),
  };
}

/** Null when no provider is configured: there is no sync, and nothing about it shows. */
export const SyncContext = createContext<Sync | null>(null);
export const useSync = (): Sync | null => useContext(SyncContext);
