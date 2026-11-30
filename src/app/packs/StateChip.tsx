import type { ChargeState } from '../../logbook';
import { STATE_LABELS } from './labels';
import styles from './Packs.module.css';

/** The charge state as a word on its colour. A button when `onClick` is given (a tap moves the pack on). */
export function StateChip({ state, onClick, label }: { state: ChargeState; onClick?: () => void; label?: string }) {
  const className = `${styles.chip} ${styles[state]}`;
  if (!onClick) return <span class={className}>{STATE_LABELS[state]}</span>;
  return (
    <button type="button" class={className} onClick={onClick} aria-label={label}>
      {STATE_LABELS[state]}
    </button>
  );
}
