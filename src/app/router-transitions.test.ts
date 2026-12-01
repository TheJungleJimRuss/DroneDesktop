// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { directionOf, route, startRouter, type Route } from './router';

const r = (tab: Route['tab'], ...rest: string[]): Route => ({ tab, rest });

describe('the direction of a route change', () => {
  it('is forward into a detail page of the same tab', () => {
    expect(directionOf(r('packs'), r('packs', '3'))).toBe('forward');
    expect(directionOf(r('more', 'backup'), r('more', 'backup', 'restore'))).toBe('forward');
  });

  it('is back to a shallower page of the same tab', () => {
    expect(directionOf(r('packs', '3'), r('packs'))).toBe('back');
  });

  it('is a tab change between tabs, whatever the depth', () => {
    expect(directionOf(r('today'), r('flights'))).toBe('tab');
    expect(directionOf(r('packs', '3'), r('flights'))).toBe('tab');
    expect(directionOf(r('today'), r('packs', '3'))).toBe('tab');
  });

  it('crossfades between pages at the same depth', () => {
    expect(directionOf(r('packs', '3'), r('packs', '4'))).toBe('tab');
  });
});

type Options = { update: () => Promise<void> | void; types?: string[] };

function fakeTransition() {
  return { ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve(), skipTransition() {} };
}

describe('route changes and view transitions', () => {
  let stop: () => void;
  const go = (hash: string) => {
    history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };
  // jsdom has no view transitions; each test installs its own fake
  const doc = document as unknown as { startViewTransition?: unknown };

  beforeEach(() => {
    history.replaceState(null, '', '#/today');
    route.value = r('today');
  });
  afterEach(() => {
    stop?.();
    delete doc.startViewTransition;
    document.body.innerHTML = '';
  });

  it('updates the route at once when the browser has no startViewTransition', () => {
    stop = startRouter(() => 'today');
    go('#/packs/3');
    expect(route.value).toEqual(r('packs', '3'));
  });

  it('is not used under reduced motion, where the screen changes at once', () => {
    const win = window as unknown as { matchMedia?: unknown };
    win.matchMedia = (query: string) => ({ matches: query.includes('reduce') });
    try {
      history.replaceState(null, '', '#/packs');
      stop = startRouter(() => 'today');
      const start = vi.fn(() => fakeTransition());
      doc.startViewTransition = start;
      go('#/packs/3');
      expect(start).not.toHaveBeenCalled();
      expect(route.value).toEqual(r('packs', '3'));
    } finally {
      delete win.matchMedia;
    }
  });

  it('without view transitions, going back still focuses the screen heading', async () => {
    document.body.innerHTML = '<main><h1>Packs</h1></main>';
    history.replaceState(null, '', '#/packs/3');
    stop = startRouter(() => 'today');
    go('#/packs');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.activeElement).toBe(document.querySelector('h1'));
  });

  it('is not used for the first sync at startup', () => {
    const start = vi.fn((options: Options) => (void options.update(), fakeTransition()));
    doc.startViewTransition = start;
    history.replaceState(null, '', '#/packs/3');
    stop = startRouter(() => 'today');
    expect(start).not.toHaveBeenCalled();
    expect(route.value).toEqual(r('packs', '3'));
  });

  it.each([
    ['#/packs', '#/packs/3', 'forward'],
    ['#/packs/3', '#/packs', 'back'],
    ['#/packs', '#/flights', 'tab'],
  ])('from %s to %s passes the %s type and shows the new route', async (from, to, type) => {
    history.replaceState(null, '', from);
    stop = startRouter(() => 'today');
    const calls: Options[] = [];
    doc.startViewTransition = vi.fn((options: Options) => (calls.push(options), fakeTransition()));
    go(to);
    expect(calls).toHaveLength(1);
    expect(calls[0].types).toEqual([type]);
    await calls[0].update();
    expect(location.hash).toBe(to);
    expect(route.value.tab).toBe(to.split('/')[1]);
  });

  it('does not start a transition when the route is unchanged', () => {
    history.replaceState(null, '', '#/packs');
    stop = startRouter(() => 'today');
    const start = vi.fn(() => fakeTransition());
    doc.startViewTransition = start;
    go('#/packs/');
    expect(start).not.toHaveBeenCalled();
  });

  it('falls back to the callback form where the options object is not supported (older Safari)', async () => {
    history.replaceState(null, '', '#/packs');
    stop = startRouter(() => 'today');
    const start = vi.fn((arg: unknown) => {
      if (typeof arg !== 'function') throw new TypeError('not a function');
      void (arg as () => void)();
      return fakeTransition();
    });
    doc.startViewTransition = start;
    go('#/packs/3');
    expect(start).toHaveBeenCalledTimes(2);
    expect(route.value).toEqual(r('packs', '3'));
  });

  it('after a back transition finishes, focuses the screen heading', async () => {
    document.body.innerHTML = '<nav><a href="#/today">Today</a></nav><main><h1>Packs</h1></main>';
    history.replaceState(null, '', '#/packs/3');
    stop = startRouter(() => 'today');
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => (finish = resolve));
    doc.startViewTransition = vi.fn((options: Options) => (void options.update(), { ...fakeTransition(), finished }));
    go('#/packs');
    const heading = document.querySelector('h1')!;
    expect(document.activeElement).not.toBe(heading);
    finish();
    await finished;
    await Promise.resolve();
    expect(document.activeElement).toBe(heading);
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('leaves focus on the tab bar when a back change came from there', async () => {
    document.body.innerHTML = '<nav><a href="#/today">Today</a></nav><main><h1>Packs</h1></main>';
    const link = document.querySelector('a')!;
    link.focus();
    history.replaceState(null, '', '#/packs/3');
    stop = startRouter(() => 'today');
    doc.startViewTransition = vi.fn((options: Options) => (void options.update(), fakeTransition()));
    go('#/packs');
    await Promise.resolve();
    await Promise.resolve();
    expect(document.activeElement).toBe(link);
  });
});
