import type { ChargeState, Pack } from '../../logbook';

export const STATE_LABELS: Record<ChargeState, string> = {
  charged: 'Charged',
  used: 'Used',
  storage: 'Storage',
  retired: 'Retired',
};

/** "6S 1300", "6S", "1300 mAh" or "" depending on what is known. */
export function specLabel(pack: Pick<Pack, 'cells' | 'capacity'>): string {
  const cells = pack.cells ? `${pack.cells}S` : '';
  if (cells && pack.capacity) return `${cells} ${pack.capacity}`;
  if (pack.capacity) return `${pack.capacity} mAh`;
  return cells;
}

export function ageLabel(days: number): string {
  if (days === 0) return 'added today';
  return days === 1 ? '1 day old' : `${days} days old`;
}

export const cyclesLabel = (cycles: number): string => (cycles === 1 ? '1 cycle' : `${cycles} cycles`);
