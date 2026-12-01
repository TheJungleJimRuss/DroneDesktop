import { useState } from 'preact/hooks';
import type { FlightMode } from '../../logbook';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { PapersCard } from './PapersCard';
import styles from './Papers.module.css';

/** Quiet marks at Start for missing or expired papers, each with a tap to fix. Never a block. */
export function RegistrationMarks({ aircraftId, mode, spotId }: { aircraftId: number; mode: FlightMode; spotId: number }) {
  const marks = useQuery((l) => l.startMarks(aircraftId, { mode, spotId }), [aircraftId, mode, spotId]);
  if (!marks || marks.length === 0) return null;
  return (
    <div class={styles.marks}>
      {marks.map((mark) => (
        <p key={mark.kind} class={styles.mark}>
          {mark.text}.{' '}
          <a href={mark.fix === 'papers' ? hrefFor('more', 'papers') : hrefFor('more', 'gear', 'aircraft', String(aircraftId))}>Fix</a>
        </p>
      ))}
    </div>
  );
}

/** The Papers button on Fly: opens the full-screen card for this session's mode and the chosen aircraft. */
export function PapersButton({ aircraftId, mode }: { aircraftId?: number; mode: FlightMode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" class={styles.papersButton} onClick={() => setOpen(true)}>
        Papers
      </button>
      {open && <PapersCard mode={mode} aircraftId={aircraftId} onClose={() => setOpen(false)} />}
    </>
  );
}
