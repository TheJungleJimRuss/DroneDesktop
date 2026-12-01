import { signal } from '@preact/signals';

/**
 * A small signal-based hash router (`#/packs/3`). Hash routes keep deep links and the back button
 * working on the GitHub Pages sub-path, because the server only ever sees the page itself.
 */
export const TABS = ['today', 'flights', 'fly', 'packs', 'more'] as const;
export type Tab = (typeof TABS)[number];

export interface Route {
  tab: Tab;
  /** Path segments below the tab, e.g. `['3']` for `#/packs/3`. */
  rest: string[];
}

export function parseHash(hash: string): Route | null {
  if (!hash.startsWith('#/')) return null;
  const [tab, ...rest] = hash.slice(2).split('/').filter(Boolean);
  if (!(TABS as readonly string[]).includes(tab)) return null;
  try {
    return { tab: tab as Tab, rest: rest.map(decodeURIComponent) };
  } catch {
    return null; // a malformed escape such as %E0
  }
}

export function hrefFor(tab: Tab, ...rest: string[]): string {
  return ['#', tab, ...rest.map(encodeURIComponent)].join('/');
}

/** The current route. Read it in components; change it with links or `navigate`. */
export const route = signal<Route>({ tab: 'today', rest: [] });

/** The route shown before the current one, so a form can go back to where it was opened from. */
let previousHash: string | null = null;

/** The view-transition type of a route change; transitions.css animates each one. */
export type Direction = 'forward' | 'back' | 'tab';

/**
 * Deeper into the same tab is `forward` (a detail page slides in), shallower is `back`; anything
 * else (another tab, or a sibling page at the same depth) is a `tab` crossfade.
 */
export function directionOf(from: Route, to: Route): Direction {
  if (from.tab !== to.tab) return 'tab';
  if (to.rest.length > from.rest.length) return 'forward';
  if (to.rest.length < from.rest.length) return 'back';
  return 'tab';
}

/**
 * Starts following `location.hash`. With no valid route, `fallback` is shown and written into the
 * address with `replaceState`, so it adds no history entry and Back still leaves the app.
 */
export function startRouter(fallback: () => Tab): () => void {
  // the route being shown, which runs ahead of `route` while a view transition captures the old screen
  let target = route.value;
  let started = false;
  const sync = () => {
    const parsed = parseHash(location.hash);
    let next: Route;
    if (parsed) {
      next = parsed;
    } else {
      const tab = fallback();
      history.replaceState(history.state, '', hrefFor(tab));
      next = { tab, rest: [] };
    }
    const current = hrefFor(target.tab, ...target.rest);
    const changed = current !== hrefFor(next.tab, ...next.rest);
    if (parsed && changed) previousHash = current;
    const from = target;
    target = next;
    if (!started || !changed) {
      started = true;
      route.value = next;
      return;
    }
    show(directionOf(from, next), () => (route.value = target));
  };
  sync();
  window.addEventListener('hashchange', sync);
  return () => window.removeEventListener('hashchange', sync);
}

type StartViewTransition = (arg: unknown) => { ready: Promise<void>; finished: Promise<void> };

/**
 * Changes the screen inside a view transition where the browser has one (spec motion-polish §2), else at once.
 * The update resolves only once Preact has rendered the new screen, so it is in the "new" snapshot.
 */
function show(direction: Direction, apply: () => void): void {
  const start = (document as { startViewTransition?: StartViewTransition }).startViewTransition?.bind(document);
  // under reduced motion base.css turns the animations off, so a transition would only delay the screen a frame
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!start || reduced) {
    apply();
    if (direction === 'back') setTimeout(focusHeading, 0); // once Preact has rendered the new screen
    return;
  }
  const update = async () => {
    apply();
    // signals re-render through Preact's debounced queue (a microtask); a task later it has rendered
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  let transition: ReturnType<StartViewTransition>;
  try {
    transition = start({ update, types: [direction] });
  } catch {
    transition = start(update); // older Safari: only the callback form, without types
  }
  // a skipped transition (another route change, a hidden page) still runs the update; don't log it
  transition.ready.catch(() => {});
  if (direction === 'back') transition.finished.then(focusHeading, () => {});
}

/**
 * Back links unmount the link that had focus; focus goes to the new screen's heading instead. Focus that is
 * still on something outside the screen (the tab bar, the running band) stays where it is.
 */
function focusHeading(): void {
  const main = document.querySelector('main');
  const heading = main?.querySelector('h1');
  if (!main || !heading) return;
  const active = document.activeElement;
  if (active && active !== document.body && active.isConnected && !main.contains(active)) return;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}

export function navigate(tab: Tab, ...rest: string[]): void {
  location.hash = hrefFor(tab, ...rest).slice(1);
}

/**
 * Leaves a form for `tab`/`rest`. When the form was opened from there, this steps back in history,
 * so Back afterwards doesn't reopen the form; otherwise (a deep link) it replaces the form's entry.
 */
export function returnTo(tab: Tab, ...rest: string[]): void {
  const target = hrefFor(tab, ...rest);
  if (previousHash === target && history.length > 1) history.back();
  else location.replace(target);
}
