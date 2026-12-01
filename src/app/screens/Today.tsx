import { TodayBackup } from '../backup/TodayBackup';
import { NeedsAttention } from '../today/NeedsAttention';
import { PutAway, PutAwayLine } from '../today/PutAway';
import { RunningSessionCard, TodayPacks } from '../today/TodayPacks';
import { hrefFor, route, returnTo } from '../router';
import { useQuery } from '../use-query';
import { Screen } from './Screen';
import styles from '../flights/Flights.module.css';

/** The at-home view: the Put away line, needs attention, charged packs by aircraft kind, Used packs, the running session, then the backup nudge. */
export function Today() {
  if (route.value.rest[0] === 'put-away') return <PutAwayScreen />;
  return <TodayHome />;
}

function TodayHome() {
  const running = useQuery((l) => l.todayView().then((t) => t.running ?? null));
  return (
    <Screen title="Today" kicker="What to grab before you go.">
      <PutAwayLine />
      <NeedsAttention />
      <TodayPacks />
      {running && <RunningSessionCard running={running} />}
      <TodayBackup />
    </Screen>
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
