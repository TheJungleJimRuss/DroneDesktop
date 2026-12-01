import { CLOUDS, PRECIPITATIONS, TEMPERATURES, VISIBILITIES, WIND_BANDS, isBelowMinimums, type WeatherCheckView, type WeatherPicks } from '../../logbook';
import styles from './Weather.module.css';

const WIND_LABELS: Record<(typeof WIND_BANDS)[number], string> = {
  calm: 'Calm',
  light: 'Light',
  moderate: 'Moderate',
  strong: 'Strong',
};
const WIND_HINTS: Record<(typeof WIND_BANDS)[number], string> = { calm: 'under 5 mph', light: '5–10', moderate: '10–20', strong: 'over 20' };
const VISIBILITY_LABELS: Record<(typeof VISIBILITIES)[number], string> = { '3sm-or-more': '3 SM or more', 'under-3sm': 'Under 3 SM' };
const CLOUD_LABELS: Record<(typeof CLOUDS)[number], string> = { clear: 'Clear', scattered: 'Scattered', overcast: 'Overcast', 'low-ceiling': 'Low ceiling' };
const TEMPERATURE_LABELS: Record<(typeof TEMPERATURES)[number], string> = { cold: 'Cold', mild: 'Mild', hot: 'Hot' };
const PRECIPITATION_LABELS: Record<(typeof PRECIPITATIONS)[number], string> = { none: 'None', drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow' };

export const MINIMUMS_NOTE = 'Below 107.51 minimums';

/** "Light wind, gusty · 3 SM or more · Clear · Mild · No precipitation". */
export function weatherSummary(check: WeatherPicks): string {
  const parts: string[] = [];
  if (check.wind) parts.push(`${WIND_LABELS[check.wind]} wind${check.gusty ? ', gusty' : ''}`);
  else if (check.gusty) parts.push('Gusty');
  if (check.visibility) parts.push(VISIBILITY_LABELS[check.visibility]);
  if (check.clouds) parts.push(CLOUD_LABELS[check.clouds]);
  if (check.temperature) parts.push(TEMPERATURE_LABELS[check.temperature]);
  if (check.precipitation) parts.push(check.precipitation === 'none' ? 'No precipitation' : PRECIPITATION_LABELS[check.precipitation]);
  return parts.join(' · ');
}

/** The quiet note shown for picks under 3 SM or a Low ceiling; renders nothing otherwise. */
export function MinimumsNote({ picks }: { picks: Pick<WeatherPicks, 'visibility' | 'clouds'> }) {
  return isBelowMinimums(picks) ? <p class={styles.minimums}>{MINIMUMS_NOTE}</p> : null;
}

function Group<K extends string>({
  label,
  options,
  labels,
  hints,
  value,
  onPick,
}: {
  label: string;
  options: readonly K[];
  labels: Record<K, string>;
  hints?: Record<K, string>;
  value: K | undefined;
  onPick(value: K | undefined): void;
}) {
  return (
    <div role="group" aria-label={label} class={styles.group}>
      <span class={styles.label}>{label}</span>
      <div class={styles.pills}>
        {options.map((option) => (
          <button key={option} type="button" class={styles.pill} aria-pressed={value === option} onClick={() => onPick(value === option ? undefined : option)}>
            {labels[option]}
            {hints && <small class={styles.hint}> {hints[option]}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

/** One-tap weather picks (tap again to clear) and the time of the check. Controlled by the parent. */
export function WeatherPicker({
  picks,
  onChange,
  time,
  onTime,
}: {
  picks: WeatherPicks;
  onChange(picks: WeatherPicks): void;
  /** "HH:MM" local; undefined hides the time field (the check is taken now). */
  time?: string;
  onTime?(time: string): void;
}) {
  const set = (patch: WeatherPicks) => onChange({ ...picks, ...patch });
  return (
    <div class={styles.picker}>
      <Group label="Wind" options={WIND_BANDS} labels={WIND_LABELS} hints={WIND_HINTS} value={picks.wind} onPick={(wind) => set({ wind })} />
      <div class={styles.pills}>
        <button type="button" class={styles.pill} aria-pressed={picks.gusty === true} onClick={() => set({ gusty: !picks.gusty })}>
          Gusty
        </button>
      </div>
      <Group label="Visibility" options={VISIBILITIES} labels={VISIBILITY_LABELS} value={picks.visibility} onPick={(visibility) => set({ visibility })} />
      <Group label="Clouds" options={CLOUDS} labels={CLOUD_LABELS} value={picks.clouds} onPick={(clouds) => set({ clouds })} />
      <Group label="Temperature" options={TEMPERATURES} labels={TEMPERATURE_LABELS} value={picks.temperature} onPick={(temperature) => set({ temperature })} />
      <Group label="Precipitation" options={PRECIPITATIONS} labels={PRECIPITATION_LABELS} value={picks.precipitation} onPick={(precipitation) => set({ precipitation })} />
      <MinimumsNote picks={picks} />
      {time !== undefined && onTime && (
        <label class={styles.time}>
          <span class={styles.label}>Time of check</span>
          <input class={styles.timeInput} type="time" value={time} required onInput={(e) => onTime(e.currentTarget.value)} />
        </label>
      )}
    </div>
  );
}

/** True when a weather picker holds something worth saving. */
export const hasPicks = (picks: WeatherPicks): boolean =>
  Boolean(picks.wind || picks.gusty || picks.visibility || picks.clouds || picks.temperature || picks.precipitation);

/** "09:05" in the pilot's local time, for a time input. */
export function localHHMM(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Today's date at the "HH:MM" local time of a time input, based on the logbook clock's `now`. */
export function atLocalTime(now: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const date = new Date(now);
  date.setHours(h, m, 0, 0);
  return date;
}

/** The session's weather checks, oldest first, each with its time and quiet minimums note. */
export function WeatherList({ checks }: { checks: WeatherCheckView[] }) {
  return (
    <ol class={styles.list}>
      {checks.map((check) => (
        <li key={check.id} class={styles.item}>
          <span class={styles.itemTime}>{new Date(check.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
          <span>{weatherSummary(check)}</span>
          {check.belowMinimums && <span class={styles.minimums}>{MINIMUMS_NOTE}</span>}
        </li>
      ))}
    </ol>
  );
}
