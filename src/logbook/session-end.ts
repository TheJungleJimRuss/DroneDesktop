import type { FlightRow, LogbookDb, SessionRow, SpotRow } from './db';
import type { Clock } from './index';
import { enterState } from './pack-health';

/** No Start or Stop for this long and a session closes itself. */
export const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

export interface StaleNotice {
  sessionId: number;
  spotName: string;
  /** ISO time the session ended (its last Stop, or its start). */
  endedAt: string;
}

export interface ResumeOffer {
  sessionId: number;
  spot: SpotRow;
}

export interface SummaryLine {
  name: string;
  flights: number;
  seconds: number;
}

export interface SummaryNote {
  flightId: number;
  aircraft: string;
  pack: number;
  note: string;
  crash: boolean;
}

/** What Fly shows right after End. Airtime counts finished flights only; Stop missed flights are listed apart. */
export interface SessionSummary {
  sessionId: number;
  spot: SpotRow;
  startedAt: string;
  endedAt: string;
  flightCount: number;
  totalSeconds: number;
  longestSeconds: number;
  packs: (SummaryLine & { number: number })[];
  aircraft: (SummaryLine & { id: number })[];
  crashes: number;
  /** The session's flight mode; Part 107 crashes show the reporting answer. */
  mode: SessionRow['mode'];
  /** Each crashed flight with its reporting answer (Part 107 only), so the answer can be fixed. */
  crashFlights: { flightId: number; aircraft: string; pack: number; accident?: boolean; reportedOn?: string }[];
  notes: SummaryNote[];
  stopMissed: { flightId: number; aircraft: string; pack: number; startedAt: string }[];
}

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function sessionEndCommands(db: LogbookDb, clock: Clock) {
  const newestSession = () => db.sessions.orderBy('id').last();
  const unknownSpot = (s: SessionRow): SpotRow => ({ id: s.spotId, name: 'Unknown spot', addedAt: s.startedAt });

    /** The summary of a session that has ended; undefined while it runs or if it doesn't exist. */
  async function sessionSummary(id: number): Promise<SessionSummary | undefined> {
    const session = await db.sessions.get(id);
    if (!session || session.endedAt === undefined) return undefined;
    const [spot, flights, aircraft] = await Promise.all([
      db.spots.get(session.spotId),
      db.flights.where('sessionId').equals(id).toArray(),
      db.aircraft.toArray(),
    ]);
    const aircraftName = new Map(aircraft.map((a) => [a.id, a.name]));
    const name = (f: FlightRow) => aircraftName.get(f.aircraftId) ?? 'Unknown aircraft';
    const seconds = (f: FlightRow) => (f.endedAt ? Math.round((Date.parse(f.endedAt) - Date.parse(f.startedAt)) / 1000) : 0);
    const done = flights.filter((f) => f.endedAt !== undefined);
    const order = (a: FlightRow, b: FlightRow) => a.startedAt.localeCompare(b.startedAt) || a.id - b.id;

    const packs = new Map<number, SummaryLine & { number: number }>();
    const craft = new Map<number, SummaryLine & { id: number }>();
    for (const f of flights) {
      const p = packs.get(f.packId) ?? { number: f.packId, name: `Pack ${f.packId}`, flights: 0, seconds: 0 };
      packs.set(f.packId, { ...p, flights: p.flights + 1, seconds: p.seconds + seconds(f) });
      const c = craft.get(f.aircraftId) ?? { id: f.aircraftId, name: name(f), flights: 0, seconds: 0 };
      craft.set(f.aircraftId, { ...c, flights: c.flights + 1, seconds: c.seconds + seconds(f) });
    }
    return {
      sessionId: id,
      spot: spot ?? unknownSpot(session),
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      flightCount: flights.length,
      totalSeconds: done.reduce((sum, f) => sum + seconds(f), 0),
      longestSeconds: done.reduce((max, f) => Math.max(max, seconds(f)), 0),
      packs: [...packs.values()].sort((a, b) => a.number - b.number),
      aircraft: [...craft.values()].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name)),
      crashes: flights.filter((f) => f.crash).length,
      mode: session.mode,
      crashFlights: flights
        .filter((f) => f.crash)
        .sort(order)
        .map((f) => ({
          flightId: f.id,
          aircraft: name(f),
          pack: f.packId,
          ...(f.accident !== undefined && { accident: f.accident }),
          ...(f.reportedOn !== undefined && { reportedOn: f.reportedOn }),
        })),
      notes: flights
        .filter((f) => f.note !== '')
        .sort(order)
        .map((f) => ({ flightId: f.id, aircraft: name(f), pack: f.packId, note: f.note, crash: f.crash })),
      stopMissed: flights
        .filter((f) => f.stopMissed)
        .sort(order)
        .map((f) => ({ flightId: f.id, aircraft: name(f), pack: f.packId, startedAt: f.startedAt })),
    };
  }

  return {
    /**
     * Ends the running session if it is stale: 3 hours since its last Start or Stop, or the local day has
     * changed since then. It ends at its last Stop (never before a flight it holds began). A flight still
     * running is kept without an end time, marked Stop missed, and its pack goes to Used.
     * Returns the session it closed, if any.
     */
    async closeStale(): Promise<StaleNotice | undefined> {
      return db.transaction('rw', [db.sessions, db.spots, db.flights, db.packs], async () => {
        const session = await newestSession();
        if (!session || session.endedAt !== undefined) return undefined;
        const flights = await db.flights.where('sessionId').equals(session.id).toArray();
        const running = flights.find((f) => f.endedAt === undefined && !f.stopMissed);

        const times = [session.startedAt, session.resumedAt, ...flights.flatMap((f) => [f.startedAt, f.endedAt])]
          .filter((t): t is string => t !== undefined)
          .map((t) => new Date(t));
        const lastActivity = new Date(Math.max(...times.map((t) => t.getTime())));
        const now = clock.now();
        if (now.getTime() - lastActivity.getTime() < STALE_AFTER_MS && sameLocalDay(now, lastActivity)) return undefined;

        const ends = [session.resumedAt ?? session.startedAt, ...flights.flatMap((f) => (f.endedAt ? [f.endedAt] : []))];
        if (running) ends.push(running.startedAt);
        const endedAt = ends.reduce((a, b) => (a > b ? a : b));
        if (running) {
          await db.flights.update(running.id, { stopMissed: true });
          const pack = await db.packs.get(running.packId);
          if (pack) await db.packs.update(pack.number, enterState(pack, 'used', clock.now().toISOString()));
        }
        await db.sessions.update(session.id, { endedAt, endReason: 'stale' });
        const spot = await db.spots.get(session.spotId);
        return { sessionId: session.id, spotName: (spot ?? unknownSpot(session)).name, endedAt };
      });
    },

    /** The stale close Fly has not yet told the pilot about; there is none once a newer session exists. */
    async staleNotice(): Promise<StaleNotice | undefined> {
      const session = await newestSession();
      if (!session || session.endReason !== 'stale' || session.acknowledgedAt !== undefined) return undefined;
      const spot = await db.spots.get(session.spotId);
      return { sessionId: session.id, spotName: (spot ?? unknownSpot(session)).name, endedAt: session.endedAt! };
    },

    /** Marks the stale-close line or the summary as seen: Fly shows each only once. */
    async acknowledgeSession(id: number): Promise<void> {
      await db.sessions.update(id, { acknowledgedAt: clock.now().toISOString() });
    },

    /** The last session, when "Resume <spot> session" applies: nothing runs, it was the same mode and it ended today. */
    async resumeOffer(): Promise<ResumeOffer | undefined> {
      const session = await newestSession();
      if (!session || session.endedAt === undefined || session.mode !== 'recreational') return undefined;
      if (!sameLocalDay(new Date(session.endedAt), clock.now())) return undefined;
      const spot = await db.spots.get(session.spotId);
      return spot && { sessionId: session.id, spot };
    },

    /** Reopens the last session if it is eligible. Stop missed flights stay as they are. */
    async resumeSession(): Promise<number> {
      return db.transaction('rw', [db.sessions, db.spots], async () => {
        const session = await newestSession();
        if (!session || session.endedAt === undefined || session.mode !== 'recreational') throw new Error('There is no session to resume');
        if (!sameLocalDay(new Date(session.endedAt), clock.now())) throw new Error('That session is from another day');
        await db.sessions.update(session.id, {
          endedAt: undefined,
          endReason: undefined,
          acknowledgedAt: undefined,
          resumedAt: clock.now().toISOString(),
        });
        return session.id;
      });
    },

    sessionSummary,

    /** The summary Fly shows after End until Done: the newest session, ended by End, not yet acknowledged. */
    async pendingSummary(): Promise<SessionSummary | undefined> {
      const session = await newestSession();
      if (!session || session.endReason !== 'end' || session.acknowledgedAt !== undefined) return undefined;
      return sessionSummary(session.id);
    },
  };
}
