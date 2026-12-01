import type { ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import { ThemeContext } from '../theme';
import { viewport } from '../viewport';
import { ZuluClock } from '../ZuluClock';
import styles from './Screen.module.css';

/**
 * The shared top of every tab: a Fraunces title, a short line under it, and the Day / Night button.
 * From tablet width a page is a centred column; `board` pages (Today, Fly, Flights, Packs, More) use the full board width.
 */
export function Screen({ title, kicker, board = false, children }: { title: string; kicker: string; board?: boolean; children?: ComponentChildren }) {
  return (
    <main class={`${styles.screen} ${board ? styles.board : ''}`}>
      <header class={styles.top}>
        <div class={styles.corner}>
          {/* at desktop width the clock sits in the top bar instead (TabBar) */}
          {viewport.value !== 'desktop' && <ZuluClock />}
          <ThemeToggle />
        </div>
        <h1>{title}</h1>
        <p class={styles.kicker}>{kicker}</p>
      </header>
      <div class={styles.body}>{children}</div>
    </main>
  );
}

/** Sun by Day, moon by Night; a tap switches. Absent where no theme is followed (the startup error screen). */
function ThemeToggle() {
  const followed = useContext(ThemeContext);
  if (!followed) return null;
  const night = followed.theme.value === 'night';
  return (
    <button
      type="button"
      class={styles.themeToggle}
      aria-label="Night theme"
      aria-pressed={night}
      onClick={() => void followed.choose(night ? 'day' : 'night')}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {night ? (
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
          </>
        )}
      </svg>
    </button>
  );
}
