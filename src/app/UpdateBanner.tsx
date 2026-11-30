import { updates } from './updates';
import styles from './UpdateBanner.module.css';

/** Prompt-style update: the new version waits until the user taps Reload. */
export function UpdateBanner({ onReload }: { onReload: () => void }) {
  if (!updates.showBanner.value) return null;
  return (
    <div class={styles.banner} role="status">
      <span>A new version is ready.</span>
      <span class={styles.actions}>
        <button type="button" class={styles.later} onClick={() => updates.dismiss()}>
          Later
        </button>
        <button type="button" class={styles.reload} onClick={onReload}>
          Reload
        </button>
      </span>
    </div>
  );
}
