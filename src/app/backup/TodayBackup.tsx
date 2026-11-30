import { hrefFor } from '../router';
import { useQuery } from '../use-query';
import styles from './Backup.module.css';

/** Today's quiet backup lines: the nudge when a backup is overdue, and the first-run restore offer. */
export function TodayBackup() {
  const nudge = useQuery((l) => l.backupNudge());
  const hasData = useQuery((l) => l.hasData());
  return (
    <>
      {hasData === false && (
        <a class={styles.nudge} href={hrefFor('more', 'backup')}>
          <b>Starting fresh?</b> Or restore from a backup.
        </a>
      )}
      {nudge && (
        <a class={styles.nudge} href={hrefFor('more', 'backup')}>
          <b>Time for a backup.</b> You have flights that aren't saved outside this phone.
        </a>
      )}
    </>
  );
}
