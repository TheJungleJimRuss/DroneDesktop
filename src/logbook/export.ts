import type { FlightMode, LogbookDb, RidMethod, WeatherCheckRow } from './db';
import type { Clock } from './index';
import { localDate } from './crashes';
import { statusOf } from './checklists';
import { ridMethodLabel } from './papers';

/**
 * Ticket 15: the flight export. A CSV for spreadsheets and clients, built from the records (the flight's own
 * snapshot for registration and Remote ID, the session's details, weather and preflight check). Times are the pilot's local
 * time; the file is UTF-8 with a byte-order mark so spreadsheets read accents correctly.
 */

export interface FlightExportOptions {
  /** Local dates, YYYY-MM-DD, inclusive. Both default to no limit (all flights). */
  from?: string;
  to?: string;
  /** Defaults to all modes. */
  mode?: FlightMode;
}

export interface FlightExportFile {
  fileName: string;
  text: string;
  /** Flight rows in the file. */
  count: number;
}

/** Columns every export has, in order. */
export const EXPORT_COLUMNS = ['Date', 'Spot', 'Mode', 'Aircraft', 'Pack', 'Start', 'Stop', 'Duration', 'Crash', 'Note', 'Checklist', 'Registration'] as const;
/** Added after the common ones when the export can hold Part 107 flights (all modes, or Part 107); blank on Recreational rows. */
export const PART_107_COLUMNS = ['Authorization', 'Purpose or client', 'Remote ID', 'Weather'] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const clockTime = (iso: string): string => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
const duration = (seconds: number): string => `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;

const WIND = { calm: 'calm wind', light: 'light wind', moderate: 'moderate wind', strong: 'strong wind' } as const;
const VISIBILITY = { '3sm-or-more': 'visibility 3 SM or more', 'under-3sm': 'visibility under 3 SM' } as const;
const CLOUDS = { clear: 'clear', scattered: 'scattered clouds', overcast: 'overcast', 'low-ceiling': 'low ceiling' } as const;
const PRECIPITATION = { none: 'no precipitation', drizzle: 'drizzle', rain: 'rain', snow: 'snow' } as const;

/** "light wind, gusty; visibility 3 SM or more; clear; mild; no precipitation" for one check. */
export function weatherText(check: Partial<WeatherCheckRow>): string {
  const parts: string[] = [];
  if (check.wind) parts.push(`${WIND[check.wind]}${check.gusty ? ', gusty' : ''}`);
  else if (check.gusty) parts.push('gusty');
  if (check.visibility) parts.push(VISIBILITY[check.visibility]);
  if (check.clouds) parts.push(CLOUDS[check.clouds]);
  if (check.temperature) parts.push(check.temperature);
  if (check.precipitation) parts.push(PRECIPITATION[check.precipitation]);
  return parts.join('; ');
}

const ridText = (method: RidMethod | undefined, serial: string | undefined): string =>
  method === undefined ? '' : `${ridMethodLabel(method)}${serial ? ` ${serial}` : ''}`;

/**
 * One CSV field. Quoted when it holds a comma, quote, or line break (quotes doubled). Text a spreadsheet would
 * run as a formula (starting with = + - @ or a tab) gets a leading apostrophe.
 */
export function csvField(value: string): string {
  const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function exportCommands(db: LogbookDb, clock: Clock) {
  return {
    /** The pilot's flights as a CSV, oldest first, for a date range and mode. Running flights have no Stop or Duration. */
    async exportFlightsCsv(options: FlightExportOptions = {}): Promise<FlightExportFile> {
      const { from, to, mode } = options;
      const [flights, sessions, spots, aircraft, weather] = await Promise.all([
        db.flights.toArray(),
        db.sessions.toArray(),
        db.spots.toArray(),
        db.aircraft.toArray(),
        db.weatherChecks.toArray(),
      ]);
      const sessionById = new Map(sessions.map((s) => [s.id, s]));
      const spotName = new Map(spots.map((s) => [s.id, s.name]));
      const aircraftName = new Map(aircraft.map((a) => [a.id, a.name]));
      const checksOf = new Map<number, WeatherCheckRow[]>();
      for (const check of weather.sort((a, b) => a.at.localeCompare(b.at))) {
        checksOf.set(check.sessionId, [...(checksOf.get(check.sessionId) ?? []), check]);
      }

      const withPart107 = mode !== 'recreational';
      const header: string[] = [...EXPORT_COLUMNS, ...(withPart107 ? PART_107_COLUMNS : [])];
      const rows: string[][] = [];
      for (const flight of flights.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id - b.id)) {
        const session = sessionById.get(flight.sessionId);
        const flightMode = session?.mode ?? 'recreational';
        const day = localDate(new Date(flight.startedAt));
        if ((from && day < from) || (to && day > to) || (mode && flightMode !== mode)) continue;
        const seconds = flight.endedAt ? Math.max(0, Math.round((Date.parse(flight.endedAt) - Date.parse(flight.startedAt)) / 1000)) : undefined;
        const row = [
          day,
          session ? (spotName.get(session.spotId) ?? '') : '',
          flightMode === 'part107' ? 'Part 107' : 'Recreational',
          aircraftName.get(flight.aircraftId) ?? '',
          String(flight.packId),
          clockTime(flight.startedAt),
          flight.endedAt ? clockTime(flight.endedAt) : '',
          seconds === undefined ? '' : duration(seconds),
          flight.crash ? 'Yes' : 'No',
          flight.note,
          statusOf(session?.preflight),
          flight.registrationNumber ?? '',
        ];
        if (withPart107) {
          const part107 = flightMode === 'part107';
          row.push(
            part107 ? (session?.authorization ?? '') : '',
            part107 ? (session?.purpose ?? '') : '',
            part107 ? ridText(flight.ridMethod, flight.ridModuleSerial) : '',
            part107 ? (checksOf.get(flight.sessionId) ?? []).map(weatherText).join(' | ') : '',
          );
        }
        rows.push(row);
      }

      const text = `﻿${[header, ...rows].map((r) => r.map(csvField).join(',')).join('\r\n')}\r\n`;
      return { fileName: `drone-logbook-flights-${localDate(clock.now())}.csv`, text, count: rows.length };
    },
  };
}
