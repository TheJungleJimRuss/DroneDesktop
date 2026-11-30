import { useLogbook } from '../logbook-context';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { specLabel } from './labels';
import styles from './Packs.module.css';

/** On an aircraft's page: every active pack, ticked when it fits; ticking edits the pack's fits too. */
export function PacksThatFit({ aircraftId }: { aircraftId: number }) {
  const logbook = useLogbook();
  const packs = useQuery((l) => l.packsForAircraft(aircraftId), [aircraftId]);
  if (!packs) return null;
  const change = (number: number, fit: boolean) => {
    const chosen = packs.filter((p) => (p.number === number ? fit : p.fit)).map((p) => p.number);
    void logbook.setAircraftFits(aircraftId, chosen);
  };
  return (
    <section class={styles.manage} aria-label="Packs that fit">
      <h2 class={styles.heading}>Packs that fit</h2>
      {packs.length === 0 && <p class={styles.hint}>No packs yet.</p>}
      <div class={styles.ticks}>
        {packs.map((pack) => (
          <label key={pack.number} class={styles.tick}>
            <input type="checkbox" checked={pack.fit} onChange={(e) => change(pack.number, e.currentTarget.checked)} />
            <span>
              Pack {pack.number}
              {specLabel(pack) && ` · ${specLabel(pack)}`}
            </span>
          </label>
        ))}
      </div>
      <a class={styles.add} href={hrefFor('packs', 'new', String(aircraftId))}>
        Add packs
      </a>
    </section>
  );
}
