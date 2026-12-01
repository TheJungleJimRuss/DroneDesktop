import type { DayType, FlightFilter, TimeOfDay } from '../../logbook';
import { activeWeatherKeys } from '../../logbook';
import { weatherSummary } from '../field/weather';
import { shortDate } from '../today/labels';
import { MODE_LABELS } from './format';

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
  night: 'Night',
};
export const TIME_OF_DAY_HINTS: Record<TimeOfDay, string> = { morning: '5–11', midday: '11–16', evening: '16–20', night: '20–5' };
export const DAY_TYPE_LABELS: Record<DayType, string> = { weekday: 'Weekdays', weekend: 'Weekends' };
export const KIND_LABELS = { fpv: 'FPV', camera: 'Camera' } as const;

/** Names for the ids a filter holds. */
export interface FilterNames {
  aircraft: Map<number, string>;
  spots: Map<number, string>;
}

/** One active part of a filter, with the change that removes it. */
export interface FilterPart {
  key: string;
  label: string;
  /** The filter with this part cleared. */
  without(filter: FlightFilter): FlightFilter;
}

const drop = <K extends keyof FlightFilter>(...keys: K[]) => (filter: FlightFilter): FlightFilter => {
  const next = { ...filter };
  for (const key of keys) delete next[key];
  return next;
};

/** The parts of a filter that are on, in the order the sheet shows them. */
export function filterParts(filter: FlightFilter, names: FilterNames): FilterPart[] {
  const parts: FilterPart[] = [];
  const add = (key: string, label: string, without: FilterPart['without']) => parts.push({ key, label, without });
  if (filter.from || filter.to) {
    const label = filter.from && filter.to ? `${shortDate(filter.from)} – ${shortDate(filter.to)}` : filter.from ? `From ${shortDate(filter.from)}` : `Until ${shortDate(filter.to!)}`;
    add('dates', label, drop('from', 'to'));
  }
  if (filter.mode) add('mode', MODE_LABELS[filter.mode], drop('mode'));
  if (filter.aircraftId !== undefined) add('aircraft', names.aircraft.get(filter.aircraftId) ?? 'Aircraft', drop('aircraftId'));
  if (filter.kind) add('kind', KIND_LABELS[filter.kind], drop('kind'));
  if (filter.packId !== undefined) add('pack', `Pack ${filter.packId}`, drop('packId'));
  if (filter.spotId !== undefined) add('spot', names.spots.get(filter.spotId) ?? 'Spot', drop('spotId'));
  if (filter.crashesOnly) add('crashes', 'Crashes only', drop('crashesOnly'));
  if (filter.stopMissedOnly) add('missed', 'Stop missed only', drop('stopMissedOnly'));
  if (activeWeatherKeys(filter.weather).length > 0) add('weather', weatherSummary(filter.weather!), drop('weather'));
  if (filter.timeOfDay) add('time', TIME_OF_DAY_LABELS[filter.timeOfDay], drop('timeOfDay'));
  if (filter.shorterThanMinutes !== undefined) add('shorter', `Shorter than ${filter.shorterThanMinutes} min`, drop('shorterThanMinutes'));
  if (filter.longerThanMinutes !== undefined) add('longer', `Longer than ${filter.longerThanMinutes} min`, drop('longerThanMinutes'));
  if (filter.dayType) add('daytype', DAY_TYPE_LABELS[filter.dayType], drop('dayType'));
  if ((filter.text ?? '').trim()) add('text', `“${filter.text!.trim()}”`, drop('text'));
  return parts;
}
