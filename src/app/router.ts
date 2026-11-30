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

/**
 * Starts following `location.hash`. With no valid route, `fallback` is shown and written into the
 * address with `replaceState`, so it adds no history entry and Back still leaves the app.
 */
export function startRouter(fallback: () => Tab): () => void {
  const sync = () => {
    const parsed = parseHash(location.hash);
    if (parsed) {
      const current = hrefFor(route.value.tab, ...route.value.rest);
      if (current !== hrefFor(parsed.tab, ...parsed.rest)) previousHash = current;
      route.value = parsed;
      return;
    }
    const tab = fallback();
    history.replaceState(history.state, '', hrefFor(tab));
    route.value = { tab, rest: [] };
  };
  sync();
  window.addEventListener('hashchange', sync);
  return () => window.removeEventListener('hashchange', sync);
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
