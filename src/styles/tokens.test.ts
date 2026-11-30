import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Resolves every custom property in tokens.css to a hex colour, following var() references. */
function readTokens(): Map<string, string> {
  const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
  const raw = new Map<string, string>();
  for (const [, name, value] of css.matchAll(/(--[\w-]+):\s*([^;]+);/g)) raw.set(name, value.trim());
  const resolve = (value: string): string => {
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    return ref ? resolve(raw.get(ref[1]) ?? '') : value;
  };
  return new Map([...raw].map(([name, value]) => [name, resolve(value)]));
}

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [text, background, minimum]: 4.5 for body text (WCAG AA), 3 for icons and large display text.
const PAIRINGS: [string, string, number][] = [
  ['--color-ink', '--color-bg', 4.5],
  ['--color-ink', '--color-raised', 4.5],
  ['--color-secondary', '--color-bg', 4.5],
  ['--color-secondary', '--color-raised', 4.5],
  ['--color-title', '--color-bg', 4.5],
  ['--color-title', '--color-raised', 4.5],
  ['--color-warn', '--color-bg', 4.5],
  ['--state-charged-fg', '--state-charged-bg', 4.5],
  ['--state-used-fg', '--state-used-bg', 4.5],
  ['--state-storage-fg', '--state-storage-bg', 4.5],
  ['--state-retired-fg', '--color-bg', 4.5],
  ['--tab-fg', '--color-bg', 4.5],
  ['--tab-active-fg', '--tab-active-bg', 4.5],
  ['--tab-active-fg', '--color-bg', 4.5],
  ['--button-primary-fg', '--button-primary-bg', 4.5],
  ['--choice-selected-fg', '--choice-selected-bg', 4.5],
  ['--color-warn', '--color-raised', 4.5],
  ['--fly-fg', '--fly-bg', 3],
  ['--color-focus', '--color-bg', 3],
];

describe('Day tokens', () => {
  const tokens = readTokens();

  it('holds the spec Day palette', () => {
    expect(tokens.get('--color-bg')).toBe('#f5ecd2');
    expect(tokens.get('--color-ink')).toBe('#4a0714');
    expect(tokens.get('--color-title')).toBe('#a1081f');
    expect(tokens.get('--color-secondary')).toBe('#7a3a2e');
    expect(tokens.get('--state-charged-bg')).toBe('#1570ac');
    expect(tokens.get('--state-used-bg')).toBe('#f06b04');
    expect(tokens.get('--state-storage-bg')).toBe('#fbb728');
  });

  it.each(PAIRINGS)('%s on %s reaches %d:1', (fg, bg, minimum) => {
    const ratio = contrast(tokens.get(fg)!, tokens.get(bg)!);
    expect(ratio).toBeGreaterThanOrEqual(minimum);
  });
});
