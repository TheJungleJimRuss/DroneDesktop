import type { JSX } from 'preact';
import { TABS, hrefFor, route, type Tab } from './router';
import { viewport } from './viewport';
import { ZuluClock } from './ZuluClock';
import styles from './TabBar.module.css';

const LABELS: Record<Tab, string> = { today: 'Today', flights: 'Flights', fly: 'Fly', packs: 'Packs', more: 'More' };

/** From tablet width up the bar is a top bar with Fly as a pill at its right end, so Fly comes last there too. */
const TOP_BAR_ORDER: readonly Tab[] = ['today', 'flights', 'packs', 'more', 'fly'];

// Icon paths from prototypes/visual-direction-r2.
const ICONS: Record<Tab, JSX.Element> = {
  today: (
    <>
      <circle cx="12" cy="12" r="4.5" />
      <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </>
  ),
  flights: <path d="M4 6h16M4 12h16M4 18h10" />,
  fly: <path d="M8 5l11 7-11 7z" fill="currentColor" />,
  packs: (
    <>
      <rect x="3" y="7" width="16" height="10" rx="2" />
      <path d="M22 10v4M7 10v4M11 10v4" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.6" fill="currentColor" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      <circle cx="19" cy="12" r="1.6" fill="currentColor" />
    </>
  ),
};

/**
 * The phone's five bottom tabs, with Fly raised in the centre over the banded stripe. From 640px the
 * same nav is a top bar (TabBar.module.css): text tabs, and Fly as a pill at the right end.
 */
export function TabBar() {
  const current = route.value.tab;
  const top = viewport.value !== 'phone';
  return (
    <nav class={styles.bar} aria-label="Main">
      {top && (
        <span class={styles.brand} aria-hidden="true">
          Drone Log
        </span>
      )}
      {(top ? TOP_BAR_ORDER : TABS).map((tab) => [
        // at desktop width the Zulu clock sits just before the Fly pill
        tab === 'fly' && viewport.value === 'desktop' && <ZuluClock key="zulu" class={styles.clock} />,
        <a
          key={tab}
          href={hrefFor(tab)}
          class={`${styles.tab} ${tab === 'fly' ? styles.fly : ''}`}
          aria-current={tab === current ? 'page' : undefined}
        >
          <span class={styles.icon}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {ICONS[tab]}
            </svg>
          </span>
          {LABELS[tab]}
        </a>,
      ])}
    </nav>
  );
}
