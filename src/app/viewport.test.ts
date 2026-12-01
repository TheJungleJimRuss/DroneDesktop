import { describe, expect, it } from 'vitest';
import { DESKTOP_QUERY, TABLET_QUERY, viewportSignal } from './viewport';

function fakeMedia(width: number) {
  const lists = new Map<string, { matches: boolean; listeners: (() => void)[] }>();
  const min = (query: string) => Number(/min-width: (\d+)px/.exec(query)![1]);
  const match = (query: string) => {
    const list = { matches: width >= min(query), listeners: [] as (() => void)[] };
    lists.set(query, list);
    return { get matches() { return list.matches; }, addEventListener: (_: string, fn: () => void) => list.listeners.push(fn) };
  };
  const resize = (to: number) => {
    width = to;
    for (const [query, list] of lists) {
      list.matches = width >= min(query);
      list.listeners.forEach((fn) => fn());
    }
  };
  return { match: match as never, resize };
}

describe('viewport', () => {
  it('is phone without matchMedia', () => {
    expect(viewportSignal(undefined).value).toBe('phone');
  });

  it('reads phone, tablet and desktop from the two queries and follows resizes', () => {
    expect([TABLET_QUERY, DESKTOP_QUERY]).toEqual(['(min-width: 640px)', '(min-width: 1100px)']);
    const media = fakeMedia(375);
    const size = viewportSignal(media.match);
    expect(size.value).toBe('phone');
    media.resize(768);
    expect(size.value).toBe('tablet');
    media.resize(1440);
    expect(size.value).toBe('desktop');
    media.resize(639);
    expect(size.value).toBe('phone');
  });
});
