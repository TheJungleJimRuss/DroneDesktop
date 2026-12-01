import type { ChargeState, Pack, PackNoteKind } from '../../logbook';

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

export const NOTE_LABELS: Record<PackNoteKind, string> = { puffed: 'Puffed', damaged: 'Damaged', ok: 'OK again', other: 'Other' };

/** The words of a Retire? hint, for the pack page and Today. */
export function retireText(pack: Pick<Pack, 'hint' | 'flag' | 'cycles'>): string {
  return pack.hint === 'flagged' ? `Flagged ${pack.flag}` : `${pack.cycles} cycles`;
}

/** "4 packs charged 3+ days" / "1 pack used 7+ days". */
export function reminderLabel(reason: 'charged' | 'used', count: number): string {
  return `${count} ${count === 1 ? 'pack' : 'packs'} ${reason} ${reason === 'charged' ? 3 : 7}+ days`;
}

export const REMINDER_ADVICE = { charged: 'Store them.', used: 'Charge or store them.' } as const;
