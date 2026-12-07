import { TodayBackup } from '../backup/TodayBackup';
import { formatDay, storageLine } from '../backup/BackupPage';
import { airtime, dayLabel, flightsLabel } from '../flights/format';
import { StateChip } from '../packs/StateChip';
import { NeedsAttention } from '../today/NeedsAttention';
import { PutAway, PutAwayLine } from '../today/PutAway';
import { RunningSessionCard, TodayPacks } from '../today/TodayPacks';
import { hrefFor, route, returnTo } from '../router';
import { TodaySync } from '../sync/TodaySync';
import { useQuery } from '../use-query';
import { viewport } from '../viewport';
import { FlyConsole } from './Fly';
import { Screen } from './Screen';
import styles from '../flights/Flights.module.css';
import board from './Board.module.css';
import own from '../today/Today.module.css';

/** The at-home view: the Put away line, needs attention, charged packs by aircraft kind, Used packs, the running session, then the backup nudge. */
export function Today() {
  if (route.value.rest[0] === 'put-away') return <PutAwayScreen />;
  return viewport.value === 'phone' ? <TodayHome /> : <TodayBoard />;
}

const KICKER = 'What to grab before you go.';

function TodayHome() {
  const running = useQuery((l) => l.todayView().then((t) => t.running ?? null));
  return (
    <Screen title="Today" kicker={KICKER}>
      <PutAwayLine />
      <NeedsAttention />
      <TodayPacks />
      {running && <RunningSessionCard running={running} />}
      <TodayBackup />
      <TodaySync />
    </Screen>
  );
}

/** From tablet width: the Put away line, then a board with Fly as its biggest panel (ticket 17). */
function TodayBoard() {
  return (
    <Screen title="Today" kicker={KICKER} board>
      <PutAwayLine />
      <TodaySync />
      <div class={`${board.board} ${board.today}`}>
        <section class={`${board.panel} ${board.hero}`} aria-labelledby="panel-fly">
          <h2 id="panel-fly" class={board.panelHeading}>
            Fly
          </h2>
          <FlyConsole onBoard />
        </section>
        <section class={board.panel} aria-labelledby="panel-ready">
          <h2 id="panel-ready" class={board.panelHeading}>
            Ready to fly
          </h2>
          <NeedsAttention />
          <TodayPacks />
        </section>
        <PacksPanel />
        <RecentFlightsPanel />
        <BackupPanel />
      </div>
    </Screen>
  );
}

/** How many packs are in each charge state, with the way to the Packs board. */
function PacksPanel() {
  const list = useQuery((l) => l.packList());
  return (
    <section class={board.panel} aria-labelledby="panel-packs">
      <h2 id="panel-packs" class={board.panelHeading}>
        Packs
      </h2>
      {list && (
        <ul class={own.list} role="list">
          {(['charged', 'used', 'storage'] as const).map((state) => (
            <li key={state} class={own.stateCount}>
              <StateChip state={state} />
              <span>{list[state].length === 1 ? '1 pack' : `${list[state].length} packs`}</span>
            </li>
          ))}
        </ul>
      )}
      <a class={`${own.link} ${own.panelLink}`} href={hrefFor('packs')}>
        All packs
      </a>
    </section>
  );
}

/** The four newest sessions; each opens its page on Flights. */
function RecentFlightsPanel() {
  const sessions = useQuery((l) => l.sessionList().then((all) => all.slice(0, 4)));
  return (
    <section class={board.panel} aria-labelledby="panel-recent">
      <h2 id="panel-recent" class={board.panelHeading}>
        Recent flights
      </h2>
      {sessions?.length === 0 && <p class={own.quiet}>No flights yet.</p>}
      {sessions && sessions.length > 0 && (
        <ul class={own.list} role="list">
          {sessions.map((s) => (
            <li key={s.id}>
              <a class={styles.card} href={hrefFor('flights', String(s.id))}>
                <span class={styles.cardTop}>
                  <span>
                    {dayLabel(s.startedAt)} · {s.spotName}
                  </span>
                  <span>{airtime(s.seconds)}</span>
                </span>
                <span class={styles.facts}>
                  {flightsLabel(s.flights)}
                  {s.running && ' · running now'}
                  {s.crashes > 0 && ' · '}
                  {s.crashes > 0 && <span class={styles.mark}>{s.crashes > 1 ? `Crash ×${s.crashes}` : 'Crash'}</span>}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a class={`${own.link} ${own.panelLink}`} href={hrefFor('flights')}>
        All flights
      </a>
    </section>
  );
}

/** The last backup and storage status, Today's backup nudge, and the way to Backup. */
function BackupPanel() {
  const status = useQuery((l) => l.backupStatus());
  return (
    <section class={board.panel} aria-labelledby="panel-backup">
      <h2 id="panel-backup" class={board.panelHeading}>
        Backup
      </h2>
      {status && (
        <>
          <p>{status.lastBackupAt ? `Last backup ${formatDay(status.lastBackupAt)}` : 'No backup yet.'}</p>
          <p class={own.quiet}>{storageLine(status.storage)}</p>
        </>
      )}
      <TodayBackup />
      <a class={`${own.link} ${own.panelLink}`} href={hrefFor('more', 'backup')}>
        Open Backup
      </a>
    </section>
  );
}

/** `#/today/put-away`: the list the Today line opens. */
function PutAwayScreen() {
  const left = useQuery((l) => l.putAway().then((p) => p.left));
  return (
    <Screen title="Put away" kicker="After flying: what's left to do.">
      <a class={styles.back} href={hrefFor('today')}>
        ← Today
      </a>
      {left === 0 && <p>Nothing left to put away.</p>}
      <PutAway onDone={() => returnTo('today')} />
    </Screen>
  );
}
