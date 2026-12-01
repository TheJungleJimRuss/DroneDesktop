import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

/** The custom properties declared in the rule whose selector is exactly `selector`. */
function declarations(selector: string): Map<string, string> {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(CSS.replace(/\/\*[\s\S]*?\*\//g, ''));
  if (!block) throw new Error(`no rule for ${selector} in tokens.css`);
  return new Map([...block[1].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()]));
}

/** A theme's tokens resolved to hex colours: Day is `:root`; Night is `:root` with the night block laid over it. */
function theme(name: 'day' | 'night'): Map<string, string> {
  const raw = declarations(':root');
  if (name === 'night') for (const [key, value] of declarations(":root[data-theme='night']")) raw.set(key, value);
  const resolve = (value: string): string => {
    const ref = /^var\((--[\w-]+)\)$/.exec(value);
    if (ref) return resolve(raw.get(ref[1]) ?? '');
    // the hover tints: color-mix(in srgb, A p%, B), which mixes the gamma-encoded channels
    const mix = /^color-mix\(in srgb,\s*(.+?)\s+(\d+(?:\.\d+)?)%,\s*(.+)\)$/.exec(value);
    return mix ? mixSrgb(resolve(mix[1]), resolve(mix[3]), Number(mix[2]) / 100) : value;
  };
  return new Map([...raw].map(([key, value]) => [key, resolve(value)]));
}

function mixSrgb(a: string, b: string, weightOfA: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) => Math.round(channel(a, i) * weightOfA + channel(b, i) * (1 - weightOfA)))
    .map((c) => c.toString(16).padStart(2, '0'))
    .join('')}`;
}

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`not a 6-digit hex colour: ${hex}`);
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [text, background, minimum]: 4.5 for body text (WCAG AA), 3 for icons, outlines and large display text.
// Checked in both themes; add every new pairing here.
const PAIRINGS: [string, string, number][] = [
  ['--color-ink', '--color-bg', 4.5],
  ['--color-ink', '--color-raised', 4.5],
  ['--color-secondary', '--color-bg', 4.5],
  ['--color-secondary', '--color-raised', 4.5],
  ['--color-title', '--color-bg', 4.5],
  ['--color-title', '--color-raised', 4.5],
  ['--color-warn', '--color-bg', 4.5],
  ['--color-warn', '--color-raised', 4.5],
  ['--state-charged-fg', '--state-charged-bg', 4.5],
  ['--state-used-fg', '--state-used-bg', 4.5],
  ['--state-storage-fg', '--state-storage-bg', 4.5],
  ['--state-retired-fg', '--color-bg', 4.5],
  ['--state-retired-fg', '--color-raised', 4.5], // a Retired pack's card
  ['--tab-fg', '--color-bg', 4.5],
  ['--tab-active-fg', '--tab-active-bg', 4.5], // also the top bar's current text tab (ticket 17)
  ['--tab-active-fg', '--color-bg', 4.5],
  ['--button-primary-fg', '--button-primary-bg', 4.5],
  ['--choice-selected-fg', '--choice-selected-bg', 4.5],
  ['--color-warn', '--color-raised', 4.5],
  ['--fly-fg', '--fly-bg', 3], // the raised Fly icon, and the top bar's Fly pill label (22px 900: large text)
  ['--color-focus', '--color-bg', 3],
  ['--color-focus', '--color-raised', 3], // focus rings on the wide board's panels and session table
  // the running flight: timer pill inside the arch, Start / Stop, the running band on other tabs
  ['--timer-fg', '--timer-bg', 4.5],
  ['--arch-label-fg', '--band-4', 4.5], // the line under the timer, on the arch's bottom band
  ['--start-fg', '--start-bg', 4.5],
  ['--stop-fg', '--stop-bg', 4.5],
  ['--running-fg', '--running-bg', 4.5],
  ['--running-button-fg', '--running-button-bg', 4.5],
  ['--running-button-bg', '--running-bg', 3],
  // Stats and the flight filter
  ['--color-title', '--color-raised', 3], // chart bars on their raised panel
  // hover tints (motion-polish §3): a primary button and a raised row under the pointer
  ['--button-primary-fg', '--button-primary-hover-bg', 4.5],
  ['--color-ink', '--row-hover-bg', 4.5],
  ['--color-secondary', '--row-hover-bg', 4.5],
  ['--color-title', '--row-hover-bg', 4.5],
  ['--color-warn', '--row-hover-bg', 4.5],
  ['--state-retired-fg', '--row-hover-bg', 4.5], // a Retired pack's card
];

describe('Day tokens', () => {
  const day = theme('day');

  it('holds the spec Day palette', () => {
    expect(day.get('--color-bg')).toBe('#f5ecd2');
    expect(day.get('--color-ink')).toBe('#4a0714');
    expect(day.get('--color-title')).toBe('#a1081f');
    expect(day.get('--color-secondary')).toBe('#7a3a2e');
    expect(day.get('--state-charged-bg')).toBe('#1570ac');
    expect(day.get('--state-used-bg')).toBe('#f06b04');
    expect(day.get('--state-storage-bg')).toBe('#fbb728');
  });

  it.each(PAIRINGS)('%s on %s reaches %d:1', (fg, bg, minimum) => {
    expect(contrast(day.get(fg)!, day.get(bg)!)).toBeGreaterThanOrEqual(minimum);
  });

  it('mixes the hover tints from the theme colours', () => {
    expect(day.get('--button-primary-hover-bg')).toMatch(/^#[0-9a-f]{6}$/);
    expect(day.get('--button-primary-hover-bg')).not.toBe(day.get('--button-primary-bg'));
    expect(day.get('--row-hover-bg')).not.toBe(day.get('--color-raised'));
  });
});

describe('Motion tokens', () => {
  const root = declarations(':root');

  it('holds the spec durations and easings', () => {
    expect(root.get('--dur-press')).toBe('100ms');
    expect(root.get('--dur-quick')).toBe('160ms');
    expect(root.get('--dur-move')).toBe('240ms');
    expect(root.get('--ease-out')).toBe('cubic-bezier(0.2, 0.8, 0.2, 1)');
    expect(root.get('--ease-in')).toBe('cubic-bezier(0.4, 0, 1, 1)');
  });

  it('keeps every duration at or under 260ms (nothing waits on motion)', () => {
    const durations = [...root].filter(([name]) => name.startsWith('--dur-'));
    expect(durations.length).toBeGreaterThan(0);
    for (const [name, value] of durations) {
      const ms = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(value);
      expect(ms, `${name}: ${value}`).not.toBeNull();
      expect(Number(ms![1]) * (ms![2] === 's' ? 1000 : 1), name).toBeLessThanOrEqual(260);
    }
  });
});

describe('Night (Ember) tokens', () => {
  const night = theme('night');

  it('holds the spec Ember palette', () => {
    const expected: Record<string, string> = {
      '--color-bg': '#1a0b0a',
      '--color-raised': '#27130f',
      '--color-ink': '#e8d3ae',
      '--color-secondary': '#a98f74',
      '--color-title': '#f0a030',
      '--color-sparkle': '#c85604',
      '--color-dotted': '#3e2219',
      '--color-outline': '#7a4a35',
      '--color-warn': '#ee6e50',
      '--band-1': '#c85604',
      '--band-2': '#d6992a',
      '--band-3': '#8e2a1e',
      '--band-4': '#5e0a16',
      '--timer-fg': '#f2b640',
      '--start-bg': '#d6992a',
      '--start-base': '#c85604',
      '--stop-bg': '#8e0a1c',
      '--running-bg': '#5e0614',
      '--state-charged-bg': '#2a6e8a',
      '--state-used-bg': '#c85604',
      '--state-storage-bg': '#d6992a',
    };
    for (const [token, hex] of Object.entries(expected)) expect([token, night.get(token)?.toLowerCase()]).toEqual([token, hex]);
  });

  it('has no blue in the arch bands', () => {
    for (const band of ['--band-1', '--band-2', '--band-3', '--band-4']) {
      const hex = night.get(band)!;
      const [r, , b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
      expect(b, band).toBeLessThan(r);
    }
  });

  it('only overrides colours: type, shape and layout tokens are shared with Day', () => {
    for (const token of declarations(":root[data-theme='night']").keys()) {
      expect(token).not.toMatch(/^--(font|display|radius|border|tap|page|tabbar)/);
    }
  });

  it.each(PAIRINGS)('%s on %s reaches %d:1', (fg, bg, minimum) => {
    expect(contrast(night.get(fg)!, night.get(bg)!)).toBeGreaterThanOrEqual(minimum);
  });
});
