import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { openLogbook, type Logbook } from '../logbook';
import { followTheme } from './theme';

const fixedClock = { now: () => new Date('2026-11-30T09:00:00Z') };
let opened: Logbook[] = [];
let stops: (() => void)[] = [];
let dbCount = 0;

async function fresh(): Promise<Logbook> {
  const logbook = await openLogbook({ name: `test-theme-${++dbCount}`, clock: fixedClock, storage: null });
  opened.push(logbook);
  return logbook;
}

async function follow(logbook: Logbook) {
  const root = { dataset: {} as Record<string, string | undefined> };
  const following = await followTheme(logbook, root);
  stops.push(following.stop);
  return { root, following };
}

afterEach(async () => {
  stops.forEach((stop) => stop());
  stops = [];
  await Promise.all(opened.map((l) => l.delete()));
  opened = [];
});

describe('theme', () => {
  it('applies Day on a new device before the first render', async () => {
    const { root, following } = await follow(await fresh());
    expect(root.dataset.theme).toBe('day');
    expect(following.theme.value).toBe('day');
  });

  it('applies the saved Night setting on launch', async () => {
    const logbook = await fresh();
    await logbook.updateSettings({ theme: 'night' });
    const { root } = await follow(logbook);
    expect(root.dataset.theme).toBe('night');
  });

  it('switches at once on a choice and saves it in settings', async () => {
    const logbook = await fresh();
    const { root, following } = await follow(logbook);
    await following.choose('night');
    expect(root.dataset.theme).toBe('night');
    expect(following.theme.value).toBe('night');
    expect(await logbook.readSettings()).toEqual({ theme: 'night' });
  });

  it('follows a change made elsewhere, such as another tab or a restore', async () => {
    const logbook = await fresh();
    const { root } = await follow(logbook);
    await logbook.updateSettings({ theme: 'night' });
    await waitFor(() => root.dataset.theme === 'night');
  });

  it('stops following after stop()', async () => {
    const logbook = await fresh();
    const { root, following } = await follow(logbook);
    following.stop();
    await logbook.updateSettings({ theme: 'night' });
    await new Promise((r) => setTimeout(r, 20));
    expect(root.dataset.theme).toBe('day');
  });
});

async function waitFor(condition: () => boolean, timeoutMs = 500): Promise<void> {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 5));
  }
}
