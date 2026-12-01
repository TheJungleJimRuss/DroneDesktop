import { lastBackupAt } from './backup';
import type { FlightRow, LogbookDb, SessionRow } from './db';
import type { Clock } from './index';
import { packCommands } from './packs';
import { todayCommands, type AccidentItem, type AircraftCrashCheckItem, type PackCrashCheckItem } from './today';

/**
 * Put-away: the skippable after-flying list for the ended sessions since the last "Done for now".
 * Nothing about it is stored except the mark Done for now leaves in `settings`; every row is derived
 * from the records it points at, so it ticks itself off (drops out) wherever its chore gets done.
 * Accident and crash-check rows reuse needs attention's own rules, scoped to these sessions' flights.
 */

/** The settings row Done for now writes. */
export const PUT_AWAY_KEY = 'putAway';

/** Sessions up to `through` were put away at `at`; a session resumed after `at` is open again once it ends. */
export interface PutAwayMark {
  through: number;
  at: string;
}

export interface StopMissedRow {
  kind: 'stop-missed';
  key: string;
  flightId: number;
  sessionId: number;
  aircraft: string;
  pack: number;
  startedAt: string;
}

/** "N packs used": Charge all / Store all. Packs set elsewhere drop out. */
export interface UsedPacksRow {
  kind: 'used-packs';
  key: 'used-packs';
  numbers: number[];
}

/** Back up, while these sessions hold flights newer than the last backup that counted. */
export interface BackupRow {
  kind: 'backup';
  key: 'backup';
  /** Flights of these sessions not yet in a backup. */
  flights: number;
}

/** One row of Put away, in this order: Stop missed, accident, aircraft then pack crash checks, Used packs, Back up. */
export type PutAwayRow = StopMissedRow | AccidentItem | AircraftCrashCheckItem | PackCrashCheckItem | UsedPacksRow | BackupRow;

export interface PutAwaySession {
  id: number;
  spotName: string;
  endedAt: string;
}

export interface PutAwayList {
  /** The ended sessions with something left to put away, oldest first. */
  sessions: PutAwaySession[];
  rows: PutAwayRow[];
  /** Rows still to do (every row shown is still to do). */
  left: number;
}

export interface PutAwayPacks {
  charge: number[];
  store: number[];
}

async function readMark(db: LogbookDb): Promise<PutAwayMark | undefined> {
  const row = await db.settings.get(PUT_AWAY_KEY);
  const value = row?.value as Partial<PutAwayMark> | undefined;
  return typeof value?.through === 'number' && typeof value.at === 'string' ? { through: value.through, at: value.at } : undefined;
}

/** Ended and not yet put away: newer than the mark, or resumed after it (and ended again). */
const isOpen = (s: SessionRow, mark: PutAwayMark | undefined): boolean =>
  s.endedAt !== undefined && (!mark || s.id > mark.through || (s.resumedAt !== undefined && s.resumedAt > mark.at));

export function putAwayCommands(db: LogbookDb, clock: Clock) {
  const today = todayCommands(db, clock);
  const { setPackState } = packCommands(db, clock);

  async function putAway(): Promise<PutAwayList> {
    return db.transaction('r', [db.sessions, db.spots, db.flights, db.aircraft, db.packs, db.packNotes, db.maintenance, db.settings], async () => {
      const mark = await readMark(db);
      const all = await db.sessions.toArray();
      const open = all.filter((s) => isOpen(s, mark)).sort((a, b) => a.id - b.id);
      if (open.length === 0) return { sessions: [], rows: [], left: 0 };

      const running = all.find((s) => s.endedAt === undefined);
      const [flights, runningFlights, aircraft, packs, attention, last] = await Promise.all([
        db.flights.where('sessionId').anyOf(open.map((s) => s.id)).toArray(),
        running ? db.flights.where('sessionId').equals(running.id).toArray() : Promise.resolve([] as FlightRow[]),
        db.aircraft.toArray(),
        db.packs.toArray(),
        today.needsAttention(),
        lastBackupAt(db),
      ]);
      const aircraftName = new Map(aircraft.map((a) => [a.id, a.name]));
      const crashed = flights.filter((f) => f.crash && f.endedAt !== undefined);
      const flightIds = new Set(flights.map((f) => f.id));
      const crashedAircraft = new Set(crashed.map((f) => f.aircraftId));
      const crashedPacks = new Set(crashed.map((f) => f.packId));
      const flyingNow = new Set(runningFlights.map((f) => f.packId));
      const flownPacks = new Set(flights.map((f) => f.packId));
      const used = packs
        .filter((p) => p.chargeState === 'used' && flownPacks.has(p.number) && !flyingNow.has(p.number))
        .map((p) => p.number)
        .sort((a, b) => a - b);
      const unsaved = flights.filter((f) => last === undefined || f.startedAt > last);

      const rows: PutAwayRow[] = [
        ...flights
          .filter((f) => f.stopMissed && f.endedAt === undefined)
          .sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id - b.id)
          .map((f): StopMissedRow => ({
            kind: 'stop-missed',
            key: `stop-missed-${f.id}`,
            flightId: f.id,
            sessionId: f.sessionId,
            aircraft: aircraftName.get(f.aircraftId) ?? 'Unknown aircraft',
            pack: f.packId,
            startedAt: f.startedAt,
          })),
        ...attention.filter((item): item is AccidentItem => item.kind === 'accident' && flightIds.has(item.flightId)),
        ...attention.filter((item): item is AircraftCrashCheckItem => item.kind === 'aircraft-crash-check' && crashedAircraft.has(item.aircraftId)),
        ...attention.filter((item): item is PackCrashCheckItem => item.kind === 'pack-crash-check' && crashedPacks.has(item.number)),
        ...(used.length ? [{ kind: 'used-packs', key: 'used-packs', numbers: used } as const] : []),
        ...(unsaved.length ? [{ kind: 'backup', key: 'backup', flights: unsaved.length } as const] : []),
      ];

      // a session counts while any row still points at one of its flights
      const usedSet = new Set(used);
      const accidents = new Set(rows.flatMap((r) => (r.kind === 'accident' ? [r.flightId] : [])));
      const aircraftChecks = new Set(rows.flatMap((r) => (r.kind === 'aircraft-crash-check' ? [r.aircraftId] : [])));
      const packChecks = new Set(rows.flatMap((r) => (r.kind === 'pack-crash-check' ? [r.number] : [])));
      const pending = (f: FlightRow) =>
        (f.stopMissed === true && f.endedAt === undefined) ||
        accidents.has(f.id) ||
        (f.crash && f.endedAt !== undefined && (aircraftChecks.has(f.aircraftId) || packChecks.has(f.packId))) ||
        usedSet.has(f.packId) ||
        unsaved.includes(f);
      const busy = new Set(flights.filter(pending).map((f) => f.sessionId));
      const spots = new Map((await db.spots.toArray()).map((s) => [s.id, s.name]));
      const sessions = open
        .filter((s) => busy.has(s.id))
        .map((s): PutAwaySession => ({ id: s.id, spotName: spots.get(s.spotId) ?? 'Unknown spot', endedAt: s.endedAt! }));
      return { sessions, rows, left: rows.length };
    });
  }

  return {
    /** The Put away list: every ended session since the last Done for now, combined. Empty when nothing is left. */
    putAway,

    /**
     * "Done for now": clears the list for the sessions ended so far. Nothing else changes: open items keep
     * their needs-attention lines and the backup nudge.
     */
    async doneForNow(): Promise<void> {
      await db.transaction('rw', db.sessions, db.settings, async () => {
        const mark = await readMark(db);
        const ended = (await db.sessions.toArray()).filter((s) => s.endedAt !== undefined).map((s) => s.id);
        const through = Math.max(mark?.through ?? 0, ...ended);
        await db.settings.put({ key: PUT_AWAY_KEY, value: { through, at: clock.now().toISOString() } satisfies PutAwayMark });
      });
    },

    /** Charge all / Store all: each pack still Used goes to Charged or Storage (one cycle each); others are left alone. */
    async putAwayPacks(input: PutAwayPacks): Promise<void> {
      await db.transaction('rw', db.packs, async () => {
        const moves = [...input.charge.map((n) => [n, 'charged'] as const), ...input.store.map((n) => [n, 'storage'] as const)];
        for (const [number, state] of moves) {
          if ((await db.packs.get(number))?.chargeState === 'used') await setPackState(number, state);
        }
      });
    },
  };
}
