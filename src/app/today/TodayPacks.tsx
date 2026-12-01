import type { TodayPack, TodayView } from '../../logbook';
import { specLabel } from '../packs/labels';
import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import { crashCheckLabel } from './labels';
import styles from './Today.module.css';

/** Charged packs split FPV / camera (and "No aircraft"), then the packs left Used. */
export function TodayPacks() {
  const today = useQuery((l) => l.todayView());
  if (!today) return null;
  const { fpv, camera, none } = today.charged;
  const anyCharged = fpv.length + camera.length + none.length > 0;
  return (
    <>
      <section class={styles.section} aria-labelledby="ready-to-fly">
        <h2 id="ready-to-fly" class={styles.heading}>
          Charged
        </h2>
        {!anyCharged && <p class={styles.quiet}>No charged packs.</p>}
        <Group title="FPV" packs={fpv} />
        <Group title="Camera" packs={camera} />
        <Group title="No aircraft" packs={none} />
      </section>
      {today.used.length > 0 && (
        <section class={styles.section} aria-labelledby="used-packs">
          <h2 id="used-packs" class={styles.heading}>
            Used
          </h2>
          <PackLinks packs={today.used} label="Used packs" />
        </section>
      )}
    </>
  );
}

function Group({ title, packs }: { title: string; packs: TodayPack[] }) {
  if (packs.length === 0) return null;
  return (
    <>
      <h3 class={styles.subheading}>{title}</h3>
      <PackLinks packs={packs} label={`Charged ${title} packs`} />
    </>
  );
}

function PackLinks({ packs, label }: { packs: TodayPack[]; label: string }) {
  return (
    <ul class={styles.packs} role="list" aria-label={label}>
      {packs.map((pack) => {
        const spec = specLabel(pack);
        return (
          <li key={pack.number}>
            <a class={styles.pack} href={hrefFor('packs', String(pack.number))}>
              <span class={styles.packNumber}>Pack {pack.number}</span>
              {spec && <span class={styles.packSpec}>{spec}</span>}
              {pack.crashChecks > 0 && <span class={styles.packCrash}>{crashCheckLabel(pack.crashChecks)}</span>}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** The card that leads back to Fly while a session runs. */
export function RunningSessionCard({ running }: { running: NonNullable<TodayView['running']> }) {
  const flights = running.flights === 1 ? '1 flight' : `${running.flights} flights`;
  return (
    <section class={styles.section} aria-label="Running session">
      <a class={styles.running} href={hrefFor('fly')}>
        <span class={styles.runningTitle}>
          {running.flying ? 'Flying' : 'Session running'} · {running.spotName}
        </span>
        <span>
          {running.mode === 'part107' ? 'Part 107' : 'Recreational'} · {flights}
        </span>
      </a>
    </section>
  );
}
