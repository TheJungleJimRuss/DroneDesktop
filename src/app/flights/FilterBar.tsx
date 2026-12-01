import { useState } from 'preact/hooks';
import { filterIsOn, type DayType, type FlightFilter, type FlightMode, type TimeOfDay } from '../../logbook';
import { Sheet } from '../field/Sheet';
import { WeatherPicker } from '../field/weather';
import { useQuery } from '../use-query';
import field from '../field/Field.module.css';
import { clearFlightFilter, flightFilter, setFlightFilter } from './filter-state';
import { DAY_TYPE_LABELS, filterParts, KIND_LABELS, TIME_OF_DAY_HINTS, TIME_OF_DAY_LABELS, type FilterNames } from './filter-labels';
import { MODE_LABELS } from './format';
import styles from './Filter.module.css';

/** Names and choices for the filter's pickers. */
function useChoices() {
  const gear = useQuery((l) => l.aircraftGearList());
  const packs = useQuery((l) => l.packList());
  const spots = useQuery((l) => l.spots());
  if (!gear || !packs || !spots) return undefined;
  const aircraft = [...gear.aircraft.flatMap((g) => g.items), ...gear.retired.aircraft];
  const names: FilterNames = { aircraft: new Map(aircraft.map((a) => [a.id, a.name])), spots: new Map(spots.map((s) => [s.id, s.name])) };
  const packNumbers = [...packs.charged, ...packs.used, ...packs.storage, ...packs.retired].map((p) => p.number).sort((a, b) => a - b);
  return { aircraft, spots, packNumbers, names };
}

/** The Filter button, the parts that are on (each removes itself) and Clear. Shared by Flights and Stats. */
export function FilterBar() {
  const [open, setOpen] = useState(false);
  const choices = useChoices();
  const filter = flightFilter.value;
  const parts = choices ? filterParts(filter, choices.names) : [];
  const on = filterIsOn(filter);
  return (
    <section class={styles.bar} aria-label="Flight filter">
      <div class={styles.barButtons}>
        <button type="button" class={styles.filterButton} aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {on && parts.length > 0 ? `Filter (${parts.length})` : 'Filter'}
        </button>
        {on && (
          <button type="button" class={styles.clearButton} onClick={clearFlightFilter}>
            Clear filter
          </button>
        )}
      </div>
      {parts.length > 0 && (
        <ul class={styles.parts}>
          {parts.map((part) => (
            <li key={part.key}>
              <button type="button" class={styles.part} aria-label={`Remove filter: ${part.label}`} onClick={() => setFlightFilter(part.without(filter))}>
                {part.label} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && choices && <FilterSheet choices={choices} onClose={() => setOpen(false)} />}
    </section>
  );
}

function Pills<K extends string>({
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
      <span class={field.label}>{label}</span>
      <div class={styles.pills}>
        {options.map((option) => (
          <button key={option} type="button" class={styles.pill} aria-pressed={value === option} onClick={() => onPick(value === option ? undefined : option)}>
            {labels[option]}
            {hints && <small> {hints[option]}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

const MODES: FlightMode[] = ['recreational', 'part107'];
const TIMES: TimeOfDay[] = ['morning', 'midday', 'evening', 'night'];
const DAY_TYPES: DayType[] = ['weekday', 'weekend'];

/** Sets or clears one field of the filter. */
const patch = (change: Partial<Record<keyof FlightFilter, FlightFilter[keyof FlightFilter]>>) => {
  const next: Record<string, unknown> = { ...flightFilter.value };
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined || value === '' || value === false) delete next[key];
    else next[key] = value;
  }
  setFlightFilter(next as FlightFilter);
};

const minutesOf = (raw: string): number | undefined => {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined;
};

function FilterSheet({ choices, onClose }: { choices: NonNullable<ReturnType<typeof useChoices>>; onClose(): void }) {
  const filter = flightFilter.value;
  const [weatherOpen, setWeatherOpen] = useState(Boolean(filter.weather));
  return (
    <Sheet title="Filter flights" onClose={onClose}>
      <form class={field.form} onSubmit={(e) => (e.preventDefault(), onClose())}>
        <div class={styles.pair}>
          <label class={field.field}>
            <span class={field.label}>From</span>
            <input class={field.input} type="date" value={filter.from ?? ''} max={filter.to} onInput={(e) => patch({ from: e.currentTarget.value })} />
          </label>
          <label class={field.field}>
            <span class={field.label}>To</span>
            <input class={field.input} type="date" value={filter.to ?? ''} min={filter.from} onInput={(e) => patch({ to: e.currentTarget.value })} />
          </label>
        </div>
        <Pills label="Mode" options={MODES} labels={MODE_LABELS} value={filter.mode} onPick={(mode) => patch({ mode })} />
        <label class={field.field}>
          <span class={field.label}>Aircraft</span>
          <select class={field.input} value={filter.aircraftId ?? ''} onChange={(e) => patch({ aircraftId: e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value) })}>
            <option value="">Any aircraft</option>
            {choices.aircraft.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <Pills label="Aircraft kind" options={['fpv', 'camera'] as const} labels={KIND_LABELS} value={filter.kind} onPick={(kind) => patch({ kind })} />
        <label class={field.field}>
          <span class={field.label}>Pack</span>
          <select class={field.input} value={filter.packId ?? ''} onChange={(e) => patch({ packId: e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value) })}>
            <option value="">Any pack</option>
            {choices.packNumbers.map((n) => (
              <option key={n} value={n}>
                Pack {n}
              </option>
            ))}
          </select>
        </label>
        <label class={field.field}>
          <span class={field.label}>Spot</span>
          <select class={field.input} value={filter.spotId ?? ''} onChange={(e) => patch({ spotId: e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value) })}>
            <option value="">Any spot</option>
            {choices.spots.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label class={field.crashTick}>
          <input type="checkbox" checked={filter.crashesOnly === true} onChange={(e) => patch({ crashesOnly: e.currentTarget.checked })} />
          <span>Crashes only</span>
        </label>
        <label class={field.crashTick}>
          <input type="checkbox" checked={filter.stopMissedOnly === true} onChange={(e) => patch({ stopMissedOnly: e.currentTarget.checked })} />
          <span>Stop missed only</span>
        </label>
        <Pills label="Time of day" options={TIMES} labels={TIME_OF_DAY_LABELS} hints={TIME_OF_DAY_HINTS} value={filter.timeOfDay} onPick={(timeOfDay) => patch({ timeOfDay })} />
        <div class={styles.pair}>
          <label class={field.field}>
            <span class={field.label}>Shorter than (min)</span>
            <input class={field.input} type="number" inputMode="decimal" min="0" step="any" value={filter.shorterThanMinutes ?? ''} onInput={(e) => patch({ shorterThanMinutes: minutesOf(e.currentTarget.value) })} />
          </label>
          <label class={field.field}>
            <span class={field.label}>Longer than (min)</span>
            <input class={field.input} type="number" inputMode="decimal" min="0" step="any" value={filter.longerThanMinutes ?? ''} onInput={(e) => patch({ longerThanMinutes: minutesOf(e.currentTarget.value) })} />
          </label>
        </div>
        <Pills label="Day" options={DAY_TYPES} labels={DAY_TYPE_LABELS} value={filter.dayType} onPick={(dayType) => patch({ dayType })} />
        <label class={field.field}>
          <span class={field.label}>Search spot names and notes</span>
          <input class={field.input} type="search" value={filter.text ?? ''} onInput={(e) => patch({ text: e.currentTarget.value })} />
        </label>
        <div>
          <button type="button" class={styles.pill} aria-expanded={weatherOpen} onClick={() => setWeatherOpen(!weatherOpen)}>
            Weather
          </button>
          {weatherOpen && (
            <div class={styles.weather}>
              <p class={styles.hint}>Sessions without a weather check never match.</p>
              <WeatherPicker picks={filter.weather ?? {}} onChange={(weather) => patch({ weather })} />
            </div>
          )}
        </div>
        <div class={field.actions}>
          <button type="submit" class={field.primary}>
            Done
          </button>
          <button type="button" class={field.secondary} onClick={() => (clearFlightFilter(), onClose())}>
            Clear filter
          </button>
        </div>
      </form>
    </Sheet>
  );
}
