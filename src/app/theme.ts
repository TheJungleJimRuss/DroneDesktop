import { signal, type ReadonlySignal } from '@preact/signals';
import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Logbook, Theme } from '../logbook';

/** The element whose `data-theme` the tokens key off: `document.documentElement` in the app. */
export interface ThemeRoot {
  dataset: Record<string, string | undefined>;
}

export interface FollowedTheme {
  /** The theme now applied. */
  readonly theme: ReadonlySignal<Theme>;
  /** Saves the Day / Night choice in settings (so it is in the backup) and applies it at once. */
  choose(theme: Theme): Promise<void>;
  stop(): void;
}

/**
 * Applies the saved Day / Night setting to `root` and keeps it in step with the logbook, including
 * changes from another tab or a restore. The system light/dark setting is ignored on purpose:
 * Night is only ever the pilot's choice, made with the sun/moon button on every screen (spec story 108).
 * Await it before the first render so a Night launch never flashes Day.
 */
export async function followTheme(logbook: Logbook, root: ThemeRoot): Promise<FollowedTheme> {
  const theme = signal<Theme>('day');
  let stopped = false;
  // Each read or choice takes a ticket; only the latest may apply, so a slow read can't undo a newer choice.
  let latest = 0;
  const apply = (next: Theme) => {
    root.dataset.theme = next; // first, so effects on the signal see the new tokens
    theme.value = next;
  };
  const sync = async () => {
    const ticket = ++latest;
    const { theme: saved } = await logbook.readSettings();
    if (!stopped && ticket === latest) apply(saved);
  };

  await sync();
  const unsubscribe = logbook.subscribe(() => void sync());

  return {
    theme,
    async choose(next) {
      latest++;
      apply(next);
      await logbook.updateSettings({ theme: next });
    },
    stop() {
      stopped = true;
      unsubscribe();
    },
  };
}

export const ThemeContext = createContext<FollowedTheme | null>(null);

/** The app's theme, followed once in main.tsx before the first render. */
export function useTheme(): FollowedTheme {
  const followed = useContext(ThemeContext);
  if (!followed) throw new Error('useTheme() outside <ThemeContext.Provider>');
  return followed;
}
