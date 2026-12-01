import type { MaintenanceKind } from '../../logbook';

export const MAINTENANCE_LABELS: Record<MaintenanceKind, string> = {
  repair: 'Repair',
  'part-swap': 'Part swap',
  firmware: 'Firmware',
  inspection: 'Inspection',
  other: 'Other',
};

/** "1h 25m", "42m" or "0m". */
export function airtimeLabel(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export const flightsLabel = (n: number): string => (n === 1 ? '1 flight' : `${n} flights`);
