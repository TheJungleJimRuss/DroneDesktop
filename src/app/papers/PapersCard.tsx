import { useEffect, useRef } from 'preact/hooks';
import type { FlightMode } from '../../logbook';
import { closeSheet } from '../field/close-sheet';
import { useHoldSync } from '../sync/holds';
import { useQuery } from '../use-query';
import styles from './Papers.module.css';

export const MODE_LABELS: Record<FlightMode, string> = { recreational: 'Recreational', part107: 'Part 107' };

/** The full-screen Papers card for a mode and aircraft: large type, missing items as "Not set". Close returns to where it opened. */
export function PapersCard({ mode, aircraftId, onClose }: { mode: FlightMode; aircraftId?: number; onClose(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const card = useQuery((l) => l.papersCard(mode, aircraftId), [mode, aircraftId]);
  useHoldSync();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const close = () => {
    if (ref.current) void closeSheet(ref.current);
  };
  return (
    <dialog ref={ref} class={styles.card} aria-label="Papers card" onClose={onClose} onCancel={(event) => (event.preventDefault(), close())}>
      <div class={styles.cardBody}>
        <h2 class={styles.cardTitle}>Papers</h2>
        <p class={styles.cardSub}>
          {MODE_LABELS[mode]}
          {card?.aircraft && ` · ${card.aircraft}`}
        </p>
        <dl class={styles.cardLines}>
          {card?.lines.map((line) => (
            <div key={line.label} class={styles.cardLine}>
              <dt class={styles.cardLabel}>{line.label}</dt>
              <dd class={`${styles.cardValue} ${line.value === undefined ? styles.cardMissing : ''} ${line.expired ? styles.cardExpired : ''}`}>
                {line.value ?? 'Not set'}
                {line.value !== undefined && line.expired && line.detail === undefined && ' · Expired'}
              </dd>
              {line.detail && (
                <dd class={`${styles.cardDetail} ${line.expired ? styles.cardExpired : ''}`}>
                  {line.detail}
                  {line.expired && ' · Expired'}
                </dd>
              )}
            </div>
          ))}
        </dl>
        <button type="button" class={styles.cardClose} onClick={close}>
          Close
        </button>
      </div>
    </dialog>
  );
}
