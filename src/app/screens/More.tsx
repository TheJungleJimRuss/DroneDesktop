import { AircraftGear } from '../aircraft-gear/AircraftGear';
import { Checklists } from '../checklists/Checklists';
import { AddAircraft, AddGear, EditAircraft, EditGear, type Back } from '../aircraft-gear/forms';
import { BackupPage } from '../backup/BackupPage';
import { PapersPage } from '../papers/PapersPage';
import { hrefFor, route } from '../router';
import { StatsPage } from '../stats/StatsPage';
import { SpotPages } from './Spots';
import { Screen } from './Screen';
import styles from './More.module.css';

const TO_GEAR: Back = { tab: 'more', rest: ['gear'] };

export function More() {
  const [page, ...rest] = route.value.rest;
  if (page === 'gear') return <GearPages rest={rest} />;
  if (page === 'backup') return <BackupPage />;
  if (page === 'spots') return <SpotPages rest={rest} />;
  if (page === 'checklists') return <Checklists />;
  if (page === 'papers') return <PapersPage />;
  if (page === 'stats') return <StatsPage />;
  return (
    <Screen title="More" kicker="Aircraft, gear, papers and backup.">
      <ul class={styles.rows}>
        <li>
          <a class={styles.row} href={hrefFor('more', 'gear')}>
            Aircraft &amp; gear
          </a>
        </li>
        <li>
          <a class={styles.row} href={hrefFor('more', 'checklists')}>
            Checklists
          </a>
        </li>
        <li>
          <a class={styles.row} href={hrefFor('more', 'papers')}>
            Papers
          </a>
        </li>
        <li>
          <a class={styles.row} href={hrefFor('more', 'spots')}>
            Spots
          </a>
        </li>
        <li>
          <a class={styles.row} href={hrefFor('more', 'stats')}>
            Stats
          </a>
        </li>
        <li>
          <a class={styles.row} href={hrefFor('more', 'backup')}>
            Backup
          </a>
        </li>
      </ul>
    </Screen>
  );
}

/** `#/more/gear/...`: the Aircraft & gear page and its add and edit forms. */
function GearPages({ rest: [what, rawId] }: { rest: string[] }) {
  const id = Number(rawId);
  const validId = Number.isSafeInteger(id) && id > 0;
  if (what === 'new-aircraft') return <AddAircraft back={TO_GEAR} />;
  if (what === 'new-gear') return <AddGear back={TO_GEAR} />;
  if (what === 'aircraft' && validId) return <EditAircraft id={id} back={TO_GEAR} />;
  if (what === 'gear' && validId) return <EditGear id={id} back={TO_GEAR} />;
  return <AircraftGear />;
}
