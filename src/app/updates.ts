import { computed, signal, type ReadonlySignal } from '@preact/signals';

/**
 * When the prompt-style update banner may show. A new service worker waits until the user taps
 * Reload; holds (e.g. a running flight, ticket 04) keep the banner back so an update never
 * interrupts flying.
 */
export interface UpdateGate {
  showBanner: ReadonlySignal<boolean>;
  /** Called by the service worker registration when a new version is waiting. */
  newVersionWaiting(): void;
  /** Hides the banner until the next new version ("Later"). */
  dismiss(): void;
  /** Holds the banner back until the returned release function is called. Holds stack. */
  holdUpdates(): () => void;
}

export function createUpdateGate(): UpdateGate {
  const waiting = signal(false);
  const holds = signal(0);
  return {
    showBanner: computed(() => waiting.value && holds.value === 0),
    newVersionWaiting: () => (waiting.value = true),
    dismiss: () => (waiting.value = false),
    holdUpdates() {
      holds.value++;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        holds.value--;
      };
    },
  };
}

/** The app's one gate. */
export const updates = createUpdateGate();
export const holdUpdates = (): (() => void) => updates.holdUpdates();
