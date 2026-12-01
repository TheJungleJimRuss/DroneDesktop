import type { AircraftKind, FlightMode, FlightRow, LogbookDb, WeatherCheckRow } from './db';
import type { Clock } from './index';
import { localDate } from './crashes';
import type { WeatherPicks } from './field';

/**
 * Ticket 13: the flight filter and Stats. One filter is shared by the Flights tab (a flat list of matching
 * flights) and the Stats page. Everything is derived from the records on each query; nothing is stored.
 */

export const TIMES_OF_DAY = ['morning', 'midday', 'evening', 'night'] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export type DayType = 'weekday' | 'weekend';
export type ChartGrain = 'week' | 'month';

const WEATHER_KEYS = ['wind', 'gusty', 'visibility', 'clouds', 'temperature', 'precipitation'] as const;

/** Every part is optional; the parts that are set must all match. */
export interface FlightFilter {
  /** Local dates, YYYY-MM-DD, inclusive: the day the flight started. */
  from?: string;
  to?: string;
  mode?: FlightMode;
  aircraftId?: number;
  kind?: AircraftKind;
  packId?: number;
  spotId?: number;
  crashesOnly?: boolean;
  stopMissedOnly?: boolean;
  /** Each pick must be on some weather check of the flight's session. Sessions with no weather never match. */
  weather?: WeatherPicks;
  /** By the local start time: Morning 5-11, Midday 11-16, Evening 16-20, Night 20-5. */
  timeOfDay?: TimeOfDay;
  /** Flight length: a Stop missed flight counts as 0 minutes; a running flight has no length yet. */
  shorterThanMinutes?: number;
  longerThanMinutes?: number;
  dayType?: DayType;
  /** Case-insensitive text in the spot name or the flight's note. */
  text?: string;
}

/** The weather picks a filter really holds (Gusty off is no pick). */
export const activeWeatherKeys = (weather: WeatherPicks | undefined) => WEATHER_KEYS.filter((k) => weather?.[k] !== undefined && (k !== 'gusty' || weather.gusty));

/** Whether any part of the filter is set, so Flights shows a flat list instead of sessions. */
export function filterIsOn(filter: FlightFilter): boolean {
  const { weather, text, crashesOnly, stopMissedOnly, ...rest } = filter;
  return (
    activeWeatherKeys(weather).length > 0 ||
    (text ?? '').trim() !== '' ||
    crashesOnly === true ||
    stopMissedOnly === true ||
    Object.values(rest).some((v) => v !== undefined && v !== '')
  );
}

/** One matching flight, for the flat list. */
export interface FilteredFlight {
  id: number;
  sessionId: number;
  /** Local start date, YYYY-MM-DD. */
  date: string;
  startedAt: string;
  aircraftId: number;
  aircraftName: string;
  packId: number;
  spotId: number;
  spotName: string;
  mode: FlightMode;
  /** Zero for a Stop missed flight. */
  durationSeconds: number;
  crash: boolean;
  stopMissed: boolean;
  note: string;
}

/** The numbers shown for the whole filter and for each split. */
export interface StatTotals {
  /** Finished and Stop missed flights. */
  flights: number;
  /** Stop missed flights add none. */
  seconds: number;
  sessions: number;
  flyingDays: number;
  crashes: number;
  /** Over the flights with an end time; a Stop missed flight has no known length. */
  averageSeconds: number;
  longestSeconds: number;
}

export interface RankedLine {
  key: number;
  name: string;
  flights: number;
  seconds: number;
  crashes: number;
  crashesPer10: number;
}

export interface ChartBucket {
  /** Local date of the bucket's first day: a Monday for a week, the 1st for a month. */
  start: string;
  seconds: number;
}

export interface Stats {
  total: StatTotals;
  byKind: Record<AircraftKind, StatTotals>;
  byMode: Record<FlightMode, StatTotals>;
  stopMissed: number;
  aircraft: RankedLine[];
  packs: RankedLine[];
  spots: RankedLine[];
  /** Crashes per 10 flights over every matching flight. */
  crashesPer10: number;
  chart: { grain: ChartGrain; buckets: ChartBucket[] };
}

const per10 = (crashes: number, flights: number) => (flights === 0 ? 0 : (crashes / flights) * 10);

function timeOfDayOf(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 16) return 'midday';
  if (hour >= 16 && hour < 20) return 'evening';
  return 'night';
}

const dateOf = (y: number, m: number, d: number) => localDate(new Date(y, m, d));

/** The bucket a local day belongs to. */
function bucketStart(day: string, grain: ChartGrain): string {
  const [y, m, d] = day.split('-').map(Number);
  if (grain === 'month') return dateOf(y, m - 1, 1);
  const weekday = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  return dateOf(y, m - 1, d - ((weekday + 6) % 7));
}

function nextBucket(start: string, grain: ChartGrain): string {
  const [y, m, d] = start.split('-').map(Number);
  return grain === 'month' ? dateOf(y, m, 1) : dateOf(y, m - 1, d + 7);
}

interface Matched {
  row: FlightRow;
  seconds: number;
  date: string;
  mode: FlightMode;
  spotId: number;
}

export function statsCommands(db: LogbookDb, _clock: Clock) {
  /** Every flight matching the filter, newest first; the running flight has no length and is left out. */
  async function match(filter: FlightFilter): Promise<{ matched: Matched[]; aircraft: Map<number, string>; spots: Map<number, string> }> {
    const [flights, sessions, spots, aircraft, weather] = await Promise.all([
      db.flights.toArray(),
      db.sessions.toArray(),
      db.spots.toArray(),
      db.aircraft.toArray(),
      db.weatherChecks.toArray(),
    ]);
    const sessionById = new Map(sessions.map((s) => [s.id, s]));
    const spotName = new Map(spots.map((s) => [s.id, s.name]));
    const craftById = new Map(aircraft.map((a) => [a.id, a]));
    const checksBySession = new Map<number, WeatherCheckRow[]>();
    for (const c of weather) {
      const list = checksBySession.get(c.sessionId);
      if (list) list.push(c);
      else checksBySession.set(c.sessionId, [c]);
    }
    const picks = activeWeatherKeys(filter.weather);
    const text = (filter.text ?? '').trim().toLowerCase();

    const matched: Matched[] = [];
    for (const row of flights) {
      const session = sessionById.get(row.sessionId);
      if (!session) continue;
      if (row.endedAt === undefined && !row.stopMissed) continue;
      const start = new Date(row.startedAt);
      const date = localDate(start);
      const seconds = row.endedAt ? Math.round((Date.parse(row.endedAt) - Date.parse(row.startedAt)) / 1000) : 0;
      const name = spotName.get(session.spotId) ?? 'Unknown spot';

      if (filter.from && date < filter.from) continue;
      if (filter.to && date > filter.to) continue;
      if (filter.mode && session.mode !== filter.mode) continue;
      if (filter.aircraftId !== undefined && row.aircraftId !== filter.aircraftId) continue;
      if (filter.kind && craftById.get(row.aircraftId)?.kind !== filter.kind) continue;
      if (filter.packId !== undefined && row.packId !== filter.packId) continue;
      if (filter.spotId !== undefined && session.spotId !== filter.spotId) continue;
      if (filter.crashesOnly && !row.crash) continue;
      if (filter.stopMissedOnly && !row.stopMissed) continue;
      if (filter.timeOfDay && timeOfDayOf(start.getHours()) !== filter.timeOfDay) continue;
      if (filter.dayType) {
        const weekend = start.getDay() === 0 || start.getDay() === 6;
        if (weekend !== (filter.dayType === 'weekend')) continue;
      }
      if (filter.shorterThanMinutes !== undefined && !(seconds < filter.shorterThanMinutes * 60)) continue;
      if (filter.longerThanMinutes !== undefined && !(seconds > filter.longerThanMinutes * 60)) continue;
      if (text && !name.toLowerCase().includes(text) && !row.note.toLowerCase().includes(text)) continue;
      if (picks.length > 0) {
        const checks = checksBySession.get(session.id) ?? [];
        if (!picks.every((k) => checks.some((c) => c[k] === filter.weather![k]))) continue;
      }
      matched.push({ row, seconds, date, mode: session.mode, spotId: session.spotId });
    }
    matched.sort((a, b) => b.row.startedAt.localeCompare(a.row.startedAt) || b.row.id - a.row.id);
    return {
      matched,
      aircraft: new Map(aircraft.map((a) => [a.id, a.name])),
      spots: spotName,
    };
  }

  function totals(list: Matched[]): StatTotals {
    const timed = list.filter((m) => !m.row.stopMissed);
    const seconds = list.reduce((sum, m) => sum + m.seconds, 0);
    return {
      flights: list.length,
      seconds,
      sessions: new Set(list.map((m) => m.row.sessionId)).size,
      flyingDays: new Set(list.map((m) => m.date)).size,
      crashes: list.filter((m) => m.row.crash).length,
      averageSeconds: timed.length === 0 ? 0 : Math.round(seconds / timed.length),
      longestSeconds: list.reduce((max, m) => Math.max(max, m.seconds), 0),
    };
  }

  function ranked(list: Matched[], key: (m: Matched) => number, name: (key: number) => string): RankedLine[] {
    const lines = new Map<number, RankedLine>();
    for (const m of list) {
      const k = key(m);
      const line = lines.get(k) ?? { key: k, name: name(k), flights: 0, seconds: 0, crashes: 0, crashesPer10: 0 };
      line.flights += 1;
      line.seconds += m.seconds;
      if (m.row.crash) line.crashes += 1;
      lines.set(k, line);
    }
    return [...lines.values()]
      .map((l) => ({ ...l, crashesPer10: per10(l.crashes, l.flights) }))
      .sort((a, b) => b.seconds - a.seconds || b.flights - a.flights || a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  function chart(list: Matched[], grain: ChartGrain, filter: FlightFilter): ChartBucket[] {
    if (list.length === 0) return [];
    const days = list.map((m) => m.date).sort();
    // across the range: the filter's own dates when given, else first to last flight
    const first = bucketStart(filter.from && filter.from < days[0] ? filter.from : days[0], grain);
    const last = bucketStart(filter.to && filter.to > days[days.length - 1] ? filter.to : days[days.length - 1], grain);
    const buckets = new Map<string, number>();
    for (let b = first; b <= last; b = nextBucket(b, grain)) buckets.set(b, 0);
    for (const m of list) {
      const b = bucketStart(m.date, grain);
      buckets.set(b, (buckets.get(b) ?? 0) + m.seconds);
    }
    return [...buckets].map(([start, seconds]) => ({ start, seconds }));
  }

  return {
    /** The flights matching the filter, newest first, for the flat list. */
    async flightsMatching(filter: FlightFilter): Promise<FilteredFlight[]> {
      const { matched, aircraft, spots } = await match(filter);
      return matched.map(
        ({ row, seconds, date, mode, spotId }): FilteredFlight => ({
          id: row.id,
          sessionId: row.sessionId,
          date,
          startedAt: row.startedAt,
          aircraftId: row.aircraftId,
          aircraftName: aircraft.get(row.aircraftId) ?? 'Unknown aircraft',
          packId: row.packId,
          spotId,
          spotName: spots.get(spotId) ?? 'Unknown spot',
          mode,
          durationSeconds: seconds,
          crash: row.crash,
          stopMissed: row.stopMissed === true,
          note: row.note,
        }),
      );
    },

    /** Stats for the flights matching the filter. */
    async stats(filter: FlightFilter, grain: ChartGrain = 'week'): Promise<Stats> {
      const { matched, aircraft, spots } = await match(filter);
      const kindOf = new Map((await db.aircraft.toArray()).map((a) => [a.id, a.kind]));
      const ofKind = (kind: AircraftKind) => matched.filter((m) => kindOf.get(m.row.aircraftId) === kind);
      const ofMode = (mode: FlightMode) => matched.filter((m) => m.mode === mode);
      return {
        total: totals(matched),
        byKind: { fpv: totals(ofKind('fpv')), camera: totals(ofKind('camera')) },
        byMode: { recreational: totals(ofMode('recreational')), part107: totals(ofMode('part107')) },
        stopMissed: matched.filter((m) => m.row.stopMissed).length,
        aircraft: ranked(matched, (m) => m.row.aircraftId, (k) => aircraft.get(k) ?? 'Unknown aircraft'),
        packs: ranked(matched, (m) => m.row.packId, (k) => `Pack ${k}`),
        spots: ranked(matched, (m) => m.spotId, (k) => spots.get(k) ?? 'Unknown spot'),
        crashesPer10: per10(matched.filter((m) => m.row.crash).length, matched.length),
        chart: { grain, buckets: chart(matched, grain, filter) },
      };
    },
  };
}
