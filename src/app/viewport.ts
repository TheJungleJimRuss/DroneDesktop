import { signal, type ReadonlySignal } from '@preact/signals';

/**
 * Layout widths (spec "Wide screens"). CSS media queries repeat these numbers, because custom
 * properties can't be used in a media query: keep `640px` and `1100px` in the CSS in step.
 */
export const TABLET_QUERY = '(min-width: 640px)';
export const DESKTOP_QUERY = '(min-width: 1100px)';

export type Viewport = 'phone' | 'tablet' | 'desktop';

type MatchMedia = (query: string) => Pick<MediaQueryList, 'matches' | 'addEventListener'>;

/** Builds the viewport signal from `matchMedia`; without one (tests, old browsers) it stays 'phone'. */
export function viewportSignal(match: MatchMedia | undefined): ReadonlySignal<Viewport> {
  const size = signal<Viewport>('phone');
  if (!match) return size;
  const tablet = match(TABLET_QUERY);
  const desktop = match(DESKTOP_QUERY);
  const read = () => {
    size.value = desktop.matches ? 'desktop' : tablet.matches ? 'tablet' : 'phone';
  };
  read();
  tablet.addEventListener('change', read);
  desktop.addEventListener('change', read);
  return size;
}

/**
 * The one shared width signal, for the few places where JS must know the layout (tab order, which
 * view to render). Layout itself stays in CSS media queries.
 */
export const viewport = viewportSignal(typeof matchMedia === 'function' ? (q) => matchMedia(q) : undefined);
