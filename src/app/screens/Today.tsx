import { TodayBackup } from '../backup/TodayBackup';
import { NeedsAttention } from '../today/NeedsAttention';
import { RunningSessionCard, TodayPacks } from '../today/TodayPacks';
import { useQuery } from '../use-query';
import { Screen } from './Screen';

/** The at-home view: needs attention, charged packs by aircraft kind, Used packs, the running session, then the backup nudge. */
export function Today() {
  const running = useQuery((l) => l.todayView().then((t) => t.running ?? null));
  return (
    <Screen title="Today" kicker="What to grab before you go.">
      <NeedsAttention />
      <TodayPacks />
      {running && <RunningSessionCard running={running} />}
      <TodayBackup />
    </Screen>
  );
}
