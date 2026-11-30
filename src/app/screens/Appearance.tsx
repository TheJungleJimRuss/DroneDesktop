import type { Theme } from '../../logbook';
import { useTheme } from '../theme';
import styles from './Appearance.module.css';

const CHOICES: { value: Theme; label: string; hint: string }[] = [
  { value: 'day', label: 'Day', hint: 'Sunset bands' },
  { value: 'night', label: 'Night', hint: 'Ember, warm, dim' },
];

/** More › Appearance: Day or Night. Day by default; the phone's own light/dark setting is ignored. */
export function Appearance() {
  const { theme, choose } = useTheme();
  return (
    <fieldset class={styles.appearance}>
      <legend>Appearance</legend>
      <div class={styles.choices}>
        {CHOICES.map((choice) => (
          <label key={choice.value} class={styles.choice}>
            <input
              type="radio"
              name="theme"
              value={choice.value}
              checked={theme.value === choice.value}
              onChange={() => void choose(choice.value)}
            />
            <b>{choice.label}</b>
            <span class={styles.hint}>{choice.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
