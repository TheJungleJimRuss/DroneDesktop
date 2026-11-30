import { describe, expect, it } from 'vitest';
import { hrefFor, parseHash } from './router';

describe('hash routes', () => {
  it.each([
    ['#/today', 'today'],
    ['#/flights', 'flights'],
    ['#/fly', 'fly'],
    ['#/packs', 'packs'],
    ['#/more', 'more'],
  ])('%s opens the %s tab', (hash, tab) => {
    expect(parseHash(hash)).toEqual({ tab, rest: [] });
  });

  it('keeps the path below a tab for deep links', () => {
    expect(parseHash('#/packs/3')).toEqual({ tab: 'packs', rest: ['3'] });
    expect(parseHash('#/more/backup/')).toEqual({ tab: 'more', rest: ['backup'] });
  });

  it('treats a malformed escape in a deep link as no route instead of throwing', () => {
    expect(parseHash('#/packs/%E0')).toBeNull();
  });

  it.each(['', '#', '#/', '#/nowhere', 'packs'])('treats %j as no route', (hash) => {
    expect(parseHash(hash)).toBeNull();
  });

  it('builds hrefs that are relative to the page, so the GitHub Pages sub-path is kept', () => {
    expect(hrefFor('fly')).toBe('#/fly');
    expect(hrefFor('packs', '3')).toBe('#/packs/3');
  });
});
