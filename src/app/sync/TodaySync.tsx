import styles from '../backup/Backup.module.css';
import { hrefFor } from '../router';
import { useSync, type Sync } from './sync-controller';

/** How many runs in a row must fail before Today mentions it: one or two are an ordinary patchy connection. */
export const FAILURES_BEFORE_SAYING = 3;

const REFUSED = {
  'newer-format': 'Update this app to sync.',
  'too-large': 'This logbook is too large to sync.',
  corrupt: "The synced copy can't be read.",
};

/** What sync needs from the pilot, as [what, detail]; undefined while there is nothing to say. */
function need(sync: Sync): [string, string] | undefined {
  if (!sync.on.value) return undefined;
  if (sync.last.value?.outcome === 'signed-out') return ['Sync has stopped.', 'Sign in again.'];
  if (sync.waiting.value === 'conflict') return ['Sync is paused.', 'Choose which to keep.'];
  if (sync.waiting.value === 'confirm-replace') return ['Sync is paused.', 'Review the replacement.'];
  if (sync.waiting.value === 'confirm-send') return ['Sync is paused.', 'Check the account.'];
  const last = sync.last.value;
  if (last?.outcome === 'refused') return ['Sync has stopped.', REFUSED[last.reason]];
  if (sync.failures.value >= FAILURES_BEFORE_SAYING) return ['Sync keeps failing.', 'See how it stands.'];
  return undefined;
}

/** Today's quiet sync line, leading to More › Sync. Never a notification. */
export function TodaySync() {
  const sync = useSync();
  const said = sync && need(sync);
  if (!said) return null;
  return (
    <a class={styles.nudge} href={hrefFor('more', 'sync')}>
      <b>{said[0]}</b> {said[1]}
    </a>
  );
}
