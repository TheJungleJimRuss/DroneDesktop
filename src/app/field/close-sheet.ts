/**
 * Closes a modal <dialog> so its exit transition can play (spec motion-polish §1).
 *
 * Browsers that can transition `display` and `overlay` (Chromium) keep a closing dialog in the top layer by
 * themselves, so we just call close(). iOS Safari and Firefox can't, so we set `data-closing` first: the open-state
 * styles in `src/styles/dialogs.css` stop matching while the dialog is still open, the exit transition plays, and we
 * close once it ends (capped at 300 ms). Under reduced motion the fallback closes at once.
 */
const CAP_MS = 300;
const closing = new WeakMap<HTMLDialogElement, Promise<void>>();
let displayTransitions: boolean | undefined;

/** Whether this browser keeps an element visible while `display` transitions to none (allow-discrete). */
export function canTransitionDisplay(): boolean {
  if (displayTransitions !== undefined) return displayTransitions;
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.append(probe);
  getComputedStyle(probe).display;
  probe.style.setProperty('display', 'none');
  displayTransitions = getComputedStyle(probe).display === 'block';
  probe.remove();
  return displayTransitions;
}

function nativeExit(): boolean {
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('overlay', 'auto') && canTransitionDisplay();
}

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Plays the dialog's exit, then closes it. Calling it again while it is closing returns the same promise. */
export function closeSheet(dialog: HTMLDialogElement): Promise<void> {
  if (!dialog.open) return Promise.resolve();
  const running = closing.get(dialog);
  if (running) return running;
  const done = exit(dialog).finally(() => closing.delete(dialog));
  closing.set(dialog, done);
  return done;
}

async function exit(dialog: HTMLDialogElement): Promise<void> {
  if (!nativeExit() && !reducedMotion()) {
    dialog.setAttribute('data-closing', '');
    const animations = dialog.getAnimations?.({ subtree: true }) ?? [];
    await Promise.race([
      Promise.allSettled(animations.map((animation) => animation.finished)),
      new Promise((resolve) => setTimeout(resolve, CAP_MS)),
    ]);
    // reopened or reset meanwhile: leave it open
    if (!dialog.hasAttribute('data-closing')) return;
  }
  if (dialog.open) dialog.close();
  // after close(): removing it while still open would flash the open state back for a frame
  dialog.removeAttribute('data-closing');
}
