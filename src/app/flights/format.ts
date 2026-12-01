import type { FlightMode } from '../../logbook';
import { shortDate } from '../today/labels';

export const MODE_LABELS: Record<FlightMode, string> = { recreational: 'Recreational', part107: 'Part 107' };

/** The local YYYY-MM-DD of an ISO time. */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Nov 30" for an ISO time. */
export const dayLabel = (iso: string): string => shortDate(localDay(iso));

/** "12 min", "1 h 05 min" or "0 min": airtime for a list row. */
export function airtime(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}

export const flightsLabel = (n: number): string => (n === 1 ? '1 flight' : `${n} flights`);

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
