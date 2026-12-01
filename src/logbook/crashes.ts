import type { FlightRow, LogbookDb } from './db';
import type { Clock } from './index';

/** Days after a Part 107 crash that meets the reporting test by which it must be reported. */
export const REPORT_WITHIN_DAYS = 10;

const pad = (n: number) => String(n).padStart(2, '0');

/** The local calendar date of an instant, as YYYY-MM-DD. */
export const localDate = (date: Date): string => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Whole days from one YYYY-MM-DD to another (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** The last day to report a crash that ended at `endedAt`: ten calendar days after its local date. */
export function reportByDate(endedAt: string): string {
  const crashed = new Date(endedAt);
  const due = new Date(crashed.getFullYear(), crashed.getMonth(), crashed.getDate() + REPORT_WITHIN_DAYS);
  return localDate(due);
}

/** Crash checks per aircraft and per pack: each uncleared crash on a finished flight adds one. Reads `flights` and `maintenance`. */
export async function crashCheckCounts(db: LogbookDb): Promise<{ aircraft: Map<number, number>; packs: Map<number, number> }> {
  const aircraft = new Map<number, number>();
  const packs = new Map<number, number>();
  const bump = (map: Map<number, number>, id: number) => map.set(id, (map.get(id) ?? 0) + 1);
  // an entry linked to a crash (ticket 10) clears that crash from the aircraft's check; deleting the entry brings it back
  const repaired = new Set<number>();
  await db.maintenance.each((m) => {
    if (m.flightId !== undefined) repaired.add(m.flightId);
  });
  await db.flights
    .filter((f) => f.crash && f.endedAt !== undefined)
    .each((f) => {
      if (f.aircraftCheckedAt === undefined && !repaired.has(f.id)) bump(aircraft, f.aircraftId);
      if (f.packCheckedAt === undefined) bump(packs, f.packId);
    });
  return { aircraft, packs };
}

/** What marking an accident as reported records: a date (today unless given) and an optional reference. */
export interface ReportedInput {
  /** Local date, YYYY-MM-DD; never in the future. */
  on?: string;
  reference?: string;
}

export function crashCommands(db: LogbookDb, clock: Clock) {
  const nowIso = () => clock.now().toISOString();

  /** A finished, crashed flight of a Part 107 session. */
  async function crashedPart107(flightId: number): Promise<FlightRow> {
    const flight = await db.flights.get(flightId);
    if (!flight) throw new Error('That flight was not found');
    if (!flight.crash) throw new Error('That flight did not crash');
    const session = await db.sessions.get(flight.sessionId);
    if (session?.mode !== 'part107') throw new Error('Only Part 107 crashes ask about reporting');
    return flight;
  }

  return {
    /** The crash checks Start shows as quiet marks for the chosen aircraft and pack (0 means none). Never a block. */
    async crashMarks(aircraftId: number, packNumber: number): Promise<{ aircraft: number; pack: number }> {
      const counts = await crashCheckCounts(db);
      return { aircraft: counts.aircraft.get(aircraftId) ?? 0, pack: counts.packs.get(packNumber) ?? 0 };
    },

    /** "Checked, it's fine": clears the aircraft's crash check, dated on each crash it covers. */
    async clearAircraftCrashCheck(aircraftId: number): Promise<void> {
      await db.transaction('rw', db.flights, async () => {
        const at = nowIso();
        await db.flights
          .where('aircraftId')
          .equals(aircraftId)
          .filter((f) => f.crash && f.endedAt !== undefined && f.aircraftCheckedAt === undefined)
          .modify({ aircraftCheckedAt: at });
      });
    },

    /** "Looks fine": clears the pack's crash check (retiring the pack also ends it, since retired items never show). */
    async clearPackCrashCheck(packNumber: number): Promise<void> {
      await db.transaction('rw', db.flights, async () => {
        const at = nowIso();
        await db.flights
          .where('packId')
          .equals(packNumber)
          .filter((f) => f.crash && f.endedAt !== undefined && f.packCheckedAt === undefined)
          .modify({ packCheckedAt: at });
      });
    },

    /** Edits the "hurt, or over $500 of other property's damage" answer of a Part 107 crash. No clears a reported date. */
    async setAccidentAnswer(flightId: number, accident: boolean): Promise<void> {
      await db.transaction('rw', db.flights, db.sessions, async () => {
        const flight = await crashedPart107(flightId);
        if ((flight.accident === true) === accident && flight.accident !== undefined) return;
        const { reportedOn: _on, reportRef: _ref, ...rest } = flight;
        await db.flights.put({ ...rest, accident });
      });
    },

    /** Mark reported: records the date (today unless given) and an optional reference. Needs a Yes answer. */
    async markReported(flightId: number, input: ReportedInput = {}): Promise<void> {
      const today = localDate(clock.now());
      const on = input.on ?? today;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(on) || Number.isNaN(Date.parse(on))) throw new Error('That is not a date');
      if (on > today) throw new Error("The report can't be dated later than today");
      const reference = (input.reference ?? '').trim();
      await db.transaction('rw', db.flights, db.sessions, async () => {
        const flight = await crashedPart107(flightId);
        if (flight.accident !== true) throw new Error('That crash is not a reportable accident');
        const { reportRef: _old, ...rest } = flight;
        await db.flights.put({ ...rest, reportedOn: on, ...(reference && { reportRef: reference }) });
      });
    },
  };
}
