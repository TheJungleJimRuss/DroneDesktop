import { PACK_NOTE_KINDS, type ChargeState, type LogbookDb, type PackNoteKind, type PackNoteRow, type PackRow } from './db';
import type { Clock } from './index';

export { PACK_NOTE_KINDS };
export type { PackNoteKind };

/** A pack with this many cycles (and again every `CYCLE_HINT_STEP` after "Keep flying") earns a Retire? hint. One number for every pack. */
export const CYCLE_HINT_AT = 150;
export const CYCLE_HINT_STEP = 50;
/** Days a pack may sit Charged, or Used, before it earns a quiet reminder. */
export const CHARGED_REMINDER_DAYS = 3;
export const USED_REMINDER_DAYS = 7;

const DAY_MS = 86_400_000;
const MAX_NOTE_TEXT = 200;

/** What a pack's latest unanswered Puffed or Damaged note says. */
export type PackFlag = 'puffed' | 'damaged';
/** Why a Retire? hint shows: a flag (clears only with OK again) or the cycle count (Keep flying hides it). */
export type RetireReason = 'flagged' | 'cycles';
/** Which charge state a pack has sat in too long. */
export type PackReminderReason = 'charged' | 'used';

/** A pack's health as derived from its notes, cycles and the time it entered its state. */
export interface PackHealth {
  flag?: PackFlag;
  hint?: RetireReason;
  reminder?: PackReminderReason;
}

export interface PackNote {
  id: number;
  packId: number;
  at: string;
  kind: PackNoteKind;
  text: string;
}

export interface PackNoteInput {
  kind: PackNoteKind;
  /** Optional, except for Other, which is the text. */
  text?: string;
}

/** Notes newest first; notes made at the same instant keep their order of adding. */
export const newestFirst = (a: PackNoteRow, b: PackNoteRow): number => b.at.localeCompare(a.at) || b.id - a.id;

/** The flag of a pack's notes: its latest Puffed or Damaged note, unless an OK again came after it. */
export function flagOf(notes: readonly PackNoteRow[]): PackFlag | undefined {
  const latest = [...notes].sort(newestFirst).find((n) => n.kind !== 'other');
  return latest?.kind === 'puffed' || latest?.kind === 'damaged' ? latest.kind : undefined;
}

/** Flags of every pack that has one. */
export async function packFlags(db: LogbookDb): Promise<Map<number, PackFlag>> {
  const byPack = new Map<number, PackNoteRow[]>();
  await db.packNotes.each((note) => {
    const list = byPack.get(note.packId);
    if (list) list.push(note);
    else byPack.set(note.packId, [note]);
  });
  const flags = new Map<number, PackFlag>();
  for (const [pack, notes] of byPack) {
    const flag = flagOf(notes);
    if (flag) flags.set(pack, flag);
  }
  return flags;
}

/** The cycle count at which this pack's Retire? hint shows. */
export const hintThreshold = (row: Pick<PackRow, 'cycleHintAt'>): number => row.cycleHintAt ?? CYCLE_HINT_AT;

/** The first hint step (150, 200, 250, ...) above `cycles`. */
export function nextHintStep(cycles: number): number {
  let step = CYCLE_HINT_AT;
  while (step <= cycles) step += CYCLE_HINT_STEP;
  return step;
}

/** When the pack entered its charge state; packs from before the time was kept count from the day they were added. */
export const stateSince = (row: Pick<PackRow, 'stateSince' | 'addedAt'>): string => row.stateSince ?? row.addedAt;

/** Flag, Retire? hint and reminder of one pack. Retired packs have none; Storage has no reminder. */
export function healthOf(row: PackRow, flag: PackFlag | undefined, now: Date): PackHealth {
  if (row.chargeState === 'retired') return {};
  const health: PackHealth = {};
  if (flag) {
    health.flag = flag;
    health.hint = 'flagged';
  } else if (row.cycles >= hintThreshold(row)) {
    health.hint = 'cycles';
  }
  const waited = now.getTime() - new Date(stateSince(row)).getTime();
  if (row.chargeState === 'charged' && waited >= CHARGED_REMINDER_DAYS * DAY_MS) health.reminder = 'charged';
  if (row.chargeState === 'used' && waited >= USED_REMINDER_DAYS * DAY_MS) health.reminder = 'used';
  return health;
}

/** The fields to write when a pack moves to `state`: the state, and when it entered it (unchanged if it was already there). */
export function enterState(row: Pick<PackRow, 'chargeState'>, state: ChargeState, nowIso: string): Pick<PackRow, 'chargeState'> & { stateSince?: string } {
  return row.chargeState === state ? { chargeState: state } : { chargeState: state, stateSince: nowIso };
}

function cleanNote(input: PackNoteInput): { kind: PackNoteKind; text: string } {
  if (!(PACK_NOTE_KINDS as readonly string[]).includes(input.kind)) throw new Error('Pick Puffed, Damaged, OK again or Other');
  const text = (input.text ?? '').trim();
  if (text.length > MAX_NOTE_TEXT) throw new Error(`Keep the note under ${MAX_NOTE_TEXT} characters`);
  if (input.kind === 'other' && !text) throw new Error('Write what happened');
  return { kind: input.kind, text };
}

export function packHealthCommands(db: LogbookDb, clock: Clock) {
  return {
    /** A pack's notes, newest first. */
    async packNotes(packNumber: number): Promise<PackNote[]> {
      return (await db.packNotes.where('packId').equals(packNumber).toArray()).sort(newestFirst);
    },

    /** Adds a dated note to a pack's timeline. Puffed and Damaged flag the pack until an OK again. */
    async addPackNote(packNumber: number, input: PackNoteInput): Promise<number> {
      const note = cleanNote(input);
      return db.transaction('rw', db.packs, db.packNotes, async () => {
        if (!(await db.packs.get(packNumber))) throw new Error('That pack was not found');
        return db.packNotes.add({ packId: packNumber, at: clock.now().toISOString(), ...note } as PackNoteRow);
      });
    },

    /** Changes a note's kind and text; its date stays. */
    async editPackNote(id: number, input: PackNoteInput): Promise<void> {
      const note = cleanNote(input);
      await db.transaction('rw', db.packNotes, async () => {
        if (!(await db.packNotes.get(id))) throw new Error('That note was not found');
        await db.packNotes.update(id, note);
      });
    },

    async deletePackNote(id: number): Promise<void> {
      await db.packNotes.delete(id);
    },

    /**
     * "Keep flying": hides the Retire? cycle hint until 50 more cycles (200, 250, ...). A flag's hint is
     * not affected: it clears only with an OK again note.
     */
    async keepFlying(packNumber: number): Promise<void> {
      await db.transaction('rw', db.packs, async () => {
        const row = await db.packs.get(packNumber);
        if (!row) throw new Error('That pack was not found');
        if (row.cycles < hintThreshold(row)) return;
        await db.packs.update(packNumber, { cycleHintAt: nextHintStep(row.cycles) });
      });
    },
  };
}
