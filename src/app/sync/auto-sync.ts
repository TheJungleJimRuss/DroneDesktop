import { effect } from '@preact/signals';
import type { Logbook } from '../../logbook';
import { syncHeld } from './holds';
import type { Sync } from './sync-controller';

/** How long the first screen waits for the first sync. */
export const LAUNCH_WAIT_MS = 800;
/** How long after the last change a sync starts. */
export const CHANGE_DELAY_MS = 4000;

/**
 * The first sync of a launch, to be awaited before the app writes anything by itself. It gives up waiting (the sync
 * carries on) after `waitMs`, and doesn't try offline, so the app never hangs on start. `closeStale` is safe either
 * side of it: the logbook never counts it as the pilot's change.
 */
export async function syncAtLaunch(sync: Sync | null, online: () => boolean, waitMs = LAUNCH_WAIT_MS): Promise<void> {
  if (!sync?.on.value || !online()) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([attempt(sync), new Promise<void>((resolve) => (timer = setTimeout(resolve, waitMs)))]);
  clearTimeout(timer);
}

export interface Surroundings {
  /** `document`: says when the pilot comes back to the app. */
  page: EventTarget & { readonly visibilityState: string };
  /** `window`: says when the device is back online. */
  network: EventTarget;
  online(): boolean;
  delayMs?: number;
}

/**
 * Syncs on return to the app, on coming back online, a moment after a change, and as soon as nothing holds back data
 * that was waiting. Never while offline, so flying without a connection doesn't count as failing. A sync's own writes lead to one more look that writes nothing, so
 * it ends there. Returns a function that stops listening.
 */
export function startAutoSync(logbook: Logbook, sync: Sync, { page, network, online, delayMs = CHANGE_DELAY_MS }: Surroundings): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = () => {
    if (online()) void attempt(sync);
  };
  const returned = () => {
    if (page.visibilityState === 'visible') now();
  };
  const unsubscribe = logbook.subscribe(() => {
    clearTimeout(timer);
    timer = setTimeout(now, delayMs);
  });
  page.addEventListener('visibilitychange', returned);
  network.addEventListener('online', now);
  let stopped = false;
  let waitingForTabs = false;
  const released = effect(() => {
    const last = sync.last.value;
    if (last?.outcome !== 'held') return;
    if (!last.elsewhere) {
      // later, so that the run's own signals don't become this effect's
      if (!syncHeld.value) queueMicrotask(now);
    } else if (!waitingForTabs) {
      // retrying now would only be held again: wait for the other tab to let go
      waitingForTabs = true;
      void logbook.otherTabsLetGo().then(() => {
        waitingForTabs = false;
        if (!stopped) now();
      });
    }
  });
  return () => {
    stopped = true;
    released();
    clearTimeout(timer);
    unsubscribe();
    page.removeEventListener('visibilitychange', returned);
    network.removeEventListener('online', now);
  };
}

/** A run nobody asked for: an unreachable copy is already an outcome, anything else is only logged. */
const attempt = (sync: Sync): Promise<unknown> => sync.run().catch((error: unknown) => console.warn('Sync failed', error));
