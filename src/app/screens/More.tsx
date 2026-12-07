import { AircraftGear } from '../aircraft-gear/AircraftGear';
import { Checklists } from '../checklists/Checklists';
import { AddAircraft, AddGear, EditAircraft, EditGear, type Back } from '../aircraft-gear/forms';
import { BackupPage } from '../backup/BackupPage';
import { PapersPage } from '../papers/PapersPage';
import { hrefFor, route } from '../router';
import { StatsPage } from '../stats/StatsPage';
import { useSync } from '../sync/sync-controller';
import { SYNC_KICKER, SyncPage } from '../sync/SyncPage';
import { SpotPages } from './Spots';
import { Screen } from './Screen';
import styles from './More.module.css';

const TO_GEAR: Back = { tab: 'more', rest: ['gear'] };

/** More's sections: a list of rows on a phone, panels with their one-line notes from tablet width. */
const SECTIONS = [
  { page: 'gear', title: 'Aircraft & gear', note: 'What you fly and fly with.' },
  { page: 'checklists', title: 'Checklists', note: 'Your preflight lists.' },
  { page: 'papers', title: 'Papers', note: 'Your registration, TRUST and Part 107 certificate.' },
  { page: 'spots', title: 'Spots', note: 'Where you fly from.' },
  { page: 'stats', title: 'Stats', note: 'How you fly.' },
  { page: 'backup', title: 'Backup', note: 'One file with everything, kept off this device.' },
] as const;

export function More() {
  const sync = useSync();
  const [page, ...rest] = route.value.rest;
  if (page === 'sync' && sync) return <SyncPage />;
  // Sync is listed only when there is a provider to sync through
  const sections = sync ? [...SECTIONS, { page: 'sync', title: 'Sync', note: SYNC_KICKER }] : SECTIONS;
  if (page === 'gear') return <GearPages rest={rest} />;
  if (page === 'backup') return <BackupPage />;
  if (page === 'spots') return <SpotPages rest={rest} />;
  if (page === 'checklists') return <Checklists />;
  if (page === 'papers') return <PapersPage />;
  if (page === 'stats') return <StatsPage />;
  return (
    <Screen title="More" kicker="Aircraft, gear, papers and backup." board>
      <ul class={styles.rows}>
        {sections.map((section) => (
          <li key={section.page}>
            <a class={styles.row} href={hrefFor('more', section.page)}>
              <span class={styles.rowTitle}>{section.title}</span>
              <span class={styles.note}>{section.note}</span>
            </a>
          </li>
        ))}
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
