/**
 * What keeps incoming synced data waiting: an open sheet or dialog, or a form with input not yet saved. Applying
 * replaces the whole logbook and starts the screen over, which would drop either. A new form must say so here.
 */
import { computed, signal } from '@preact/signals';
import { useLayoutEffect, useState } from 'preact/hooks';

const holds = signal(0);

export const syncHeld = computed(() => holds.value > 0);

/** Holds incoming data while `active`; unmounting lets go. In place as soon as the screen shows the input. */
export function useHoldSync(active = true): void {
  useLayoutEffect(() => {
    if (!active) return;
    // peek: this must not subscribe whatever effect is running to the count
    holds.value = holds.peek() + 1;
    return () => void (holds.value = holds.peek() - 1);
  }, [active]);
}

/**
 * Holds incoming data while a form's `values` differ from what it started with. Call the returned function once they
 * are saved; the one from the render that submitted marks just what was submitted.
 */
export function useUnsavedInput(values: readonly unknown[]): () => void {
  const now = JSON.stringify(values);
  const [saved, setSaved] = useState(now);
  useHoldSync(now !== saved);
  return () => setSaved(now);
}
