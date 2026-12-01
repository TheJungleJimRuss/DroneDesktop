import type { ChargeState, FlightMode, FlightRow, LogbookDb, SessionRow, SpotRow, WeatherCheckRow } from './db';
import type { Clock } from './index';
import { localDate } from './crashes';
import { fieldCommands, type FlightView, type WeatherCheckView, type WeatherPicks } from './field';
import { statusOf, type PreflightStatus } from './checklists';

/**
 * Ticket 12: the Flights tab and the edits behind it. Every edit corrects records only: charge states and
 * pack cycles are never touched, derived counts (airtime, crash checks, accidents) recompute from the records,
 * and a crash added to an older flight raises nothing (see `settleCrash`).
 */

const PICK_KEYS = ['wind', 'gusty', 'visibility', 'clouds', 'temperature', 'precipitation'] as const;

/** One row of the Flights list. */
export interface SessionListItem {
  id: number;
  /** Local date, YYYY-MM-DD. */
  date: string;
  startedAt: string;
  endedAt?: string;
  running: boolean;
  spotName: string;
  mode: FlightMode;
  flights: number;
  /** Finished flights only; Stop missed flights count as flights with no airtime. */
  seconds: number;
  crashes: number;
  stopMissed: number;
  /** The preflight check was skipped (never opened, or nothing ticked). Shown on ended sessions only. */
  skippedChecklist: boolean;
}

export interface PageLine {
  key: number;
  name: string;
  flights: number;
  seconds: number;
}

export interface PreflightLine {
  mode: SessionRow['mode'];
  status: PreflightStatus;
  items: { id: number; text: string; tickedAt?: string }[];
  openedAt: string;
  passedAt?: string;
}

/** A session's own page: its summary numbers, flights (oldest first), details, weather and preflight check. */
export interface SessionPage {
  id: number;
  mode: FlightMode;
  startedAt: string;
  endedAt?: string;
  running: boolean;
  spot: SpotRow;
  authorization?: string;
  purpose?: string;
  weather: WeatherCheckView[];
  preflight?: PreflightLine;
  flights: FlightView[];
  totals: { flights: number; seconds: number; longestSeconds: number; crashes: number; stopMissed: number };
  packs: PageLine[];
  aircraft: PageLine[];
  /** Ended sessions of the same local day, to merge with. */
  mergeWith: { id: number; startedAt: string; spotName: string; flights: number }[];
}

export interface FlightDetail {
  flight: FlightView;
  session: { id: number; spotName: string; mode: FlightMode; startedAt: string; running: boolean };
  /** The latest flight of its aircraft or its pack: adding a crash to it raises checks and the Part 107 question. */
  isLatest: boolean;
}

/** What an edit may change; leave a field out to keep it. Give an end time or a duration, not both. */
export interface FlightEdit {
  aircraftId?: number;
  packId?: number;
  startedAt?: Date;
  endedAt?: Date;
  durationSeconds?: number;
  crash?: boolean;
  note?: string;
  /** The pack's charge state at Start, as recorded for the flight. */
  startedOn?: ChargeState;
  /** Part 107 crashes only. */
  accident?: boolean;
}

export interface NewFlight extends FlightEdit {
  sessionId: number;
  aircraftId: number;
  packId: number;
  startedAt: Date;
}

export interface SessionEdit {
  spotId?: number;
  mode?: FlightMode;
  /** Part 107 only; empty clears. */
  authorization?: string;
  purpose?: string;
}

export interface MergePreview {
  /** The earlier session: it stays. */
  keepId: number;
  /** The later session: its flights and weather move, the rest is dropped. */
  dropId: number;
  flights: number;
  weatherChecks: number;
  /** What the pilot loses, one line each; empty when nothing is. */
  dropped: string[];
}

const ordered = (a: FlightRow, b: FlightRow) => a.startedAt.localeCompare(b.startedAt) || a.id - b.id;
const secondsOf = (f: FlightRow) => (f.endedAt ? Math.round((Date.parse(f.endedAt) - Date.parse(f.startedAt)) / 1000) : 0);

export function flightCommands(db: LogbookDb, clock: Clock) {
  const field = fieldCommands(db, clock);
  const nowIso = () => clock.now().toISOString();
  const isRunning = (f: FlightRow) => f.endedAt === undefined && f.stopMissed !== true;
  /** A repair logged against a deleted flight stays in the maintenance log, no longer linked to a crash. */
  const unlinkRepairs = (flightIds: number[]) =>
    db.maintenance
      .filter((m) => m.flightId !== undefined && flightIds.includes(m.flightId))
      .modify((m) => {
        delete m.flightId;
      });

  const checkDate = (date: Date | undefined, what: string): Date | undefined => {
    if (date === undefined) return undefined;
    if (Number.isNaN(date.getTime())) throw new Error(`That ${what} is not a time`);
    if (date.getTime() > clock.now().getTime()) throw new Error(`The ${what} can't be later than now`);
    return date;
  };

  /** The flights of `column`'s value after the change, to find which one is the latest. */
  async function isLatestOf(row: FlightRow, column: 'aircraftId' | 'packId'): Promise<boolean> {
    const others = await db.flights.where(column).equals(row[column]).filter((f) => f.id !== row.id).toArray();
    return !others.some((o) => ordered(o, row) > 0);
  }

  const counted = (f: Pick<FlightRow, 'crash' | 'endedAt'> | undefined) => f !== undefined && f.crash && f.endedAt !== undefined;

  /**
   * Applies the crash rules to a row about to be saved. A crash that is no more (or never was) carries no
   * checks, answer or report. A crash that starts to count raises a check on its aircraft only if it is that
   * aircraft's latest flight, and on its pack only if it is the pack's latest; a crash that is neither's latest
   * raises nothing and asks no Part 107 question.
   */
  async function settleCrash(next: FlightRow, prev: FlightRow | undefined, mode: FlightMode, accident: boolean | undefined): Promise<FlightRow> {
    if (!next.crash) {
      const { accident: _a, reportedOn: _r, reportRef: _f, aircraftCheckedAt: _ac, packCheckedAt: _pc, ...rest } = next;
      return rest;
    }
    const row: FlightRow = { ...next };
    if (mode !== 'part107') {
      delete row.accident;
      delete row.reportedOn;
      delete row.reportRef;
    }
    const newlyCounted = counted(next) && !counted(prev);
    const aircraftLatest = newlyCounted || prev?.aircraftId !== next.aircraftId ? await isLatestOf(next, 'aircraftId') : undefined;
    const packLatest = newlyCounted || prev?.packId !== next.packId ? await isLatestOf(next, 'packId') : undefined;
    if (counted(next)) {
      // a crash that starts to count, or moves to another aircraft or pack, is dated "checked" unless it is that one's latest
      if (aircraftLatest !== undefined) {
        if (aircraftLatest) delete row.aircraftCheckedAt;
        else row.aircraftCheckedAt = nowIso();
      }
      if (packLatest !== undefined) {
        if (packLatest) delete row.packCheckedAt;
        else row.packCheckedAt = nowIso();
      }
    }
    if (mode === 'part107') {
      if (accident !== undefined) {
        if (row.accident !== accident) {
          delete row.reportedOn;
          delete row.reportRef;
        }
        row.accident = accident;
      } else if (newlyCounted && row.accident === undefined) {
        if (aircraftLatest || packLatest) row.accident = false;
      }
    }
    return row;
  }

  /** Reads and checks the times of an edit or a new flight; returns ISO strings (`endedAt` absent while unfinished). */
  function times(edit: FlightEdit, current?: { startedAt: string; endedAt?: string }): { startedAt: string; endedAt?: string } {
    if (edit.endedAt !== undefined && edit.durationSeconds !== undefined) throw new Error('Give an end time or a duration, not both');
    const start = checkDate(edit.startedAt, 'start time') ?? (current ? new Date(current.startedAt) : undefined);
    if (!start) throw new Error('A start time is needed');
    let end: Date | undefined;
    if (edit.durationSeconds !== undefined) {
      if (!Number.isFinite(edit.durationSeconds) || edit.durationSeconds < 0) throw new Error('A duration is a number of seconds, not below zero');
      end = new Date(start.getTime() + Math.round(edit.durationSeconds) * 1000);
      if (end.getTime() > clock.now().getTime()) throw new Error("The flight can't end later than now");
    } else if (edit.endedAt !== undefined) {
      end = checkDate(edit.endedAt, 'end time');
    } else if (current?.endedAt !== undefined) {
      end = new Date(current.endedAt);
    }
    if (end && end.getTime() < start.getTime()) throw new Error("The flight can't end before it started");
    return { startedAt: start.toISOString(), ...(end && { endedAt: end.toISOString() }) };
  }

  async function requirePackAndAircraft(aircraftId: number, packId: number): Promise<void> {
    if (!(await db.aircraft.get(aircraftId))) throw new Error('That aircraft was not found');
    if (!(await db.packs.get(packId))) throw new Error('That pack was not found');
  }

  async function sessionMode(id: number): Promise<FlightMode> {
    const session = await db.sessions.get(id);
    if (!session) throw new Error('That session was not found');
    return session.mode;
  }

  const cleanPicks = (picks: WeatherPicks): WeatherPicks => {
    const kept: Record<string, unknown> = {};
    for (const key of PICK_KEYS) if (picks[key] !== undefined && (key !== 'gusty' || picks.gusty)) kept[key] = picks[key];
    if (Object.keys(kept).length === 0) throw new Error('Pick at least one thing about the weather');
    return kept as WeatherPicks;
  };

  /** Updates one flight inside the caller's transaction. */
  async function applyEdit(id: number, edit: FlightEdit): Promise<void> {
    const prev = await db.flights.get(id);
    if (!prev) throw new Error('That flight was not found');
    if (isRunning(prev)) throw new Error('Stop the running flight first');
    const mode = await sessionMode(prev.sessionId);
    const aircraftId = edit.aircraftId ?? prev.aircraftId;
    const packId = edit.packId ?? prev.packId;
    if (aircraftId !== prev.aircraftId || packId !== prev.packId) await requirePackAndAircraft(aircraftId, packId);
    const when = times(edit, prev);
    const { endedAt: _e, stopMissed: _s, ...rest } = prev;
    const next: FlightRow = {
      ...rest,
      aircraftId,
      packId,
      startedAt: when.startedAt,
      ...(when.endedAt !== undefined ? { endedAt: when.endedAt } : prev.stopMissed ? { stopMissed: true } : {}),
      crash: edit.crash ?? prev.crash,
      note: edit.note === undefined ? prev.note : edit.note.trim(),
      startedOn: edit.startedOn ?? prev.startedOn,
    };
    await db.flights.put(await settleCrash(next, prev, mode, edit.accident));
  }

  /** What the Flights list shows for each session. */
  async function listSessions(): Promise<SessionListItem[]> {
    const [sessions, spots, flights] = await Promise.all([db.sessions.toArray(), db.spots.toArray(), db.flights.toArray()]);
    const spotName = new Map(spots.map((s) => [s.id, s.name]));
    const bySession = new Map<number, FlightRow[]>();
    for (const f of flights) {
      const list = bySession.get(f.sessionId);
      if (list) list.push(f);
      else bySession.set(f.sessionId, [f]);
    }
    return sessions
      .map((s): SessionListItem => {
        const own = bySession.get(s.id) ?? [];
        const running = s.endedAt === undefined;
        return {
          id: s.id,
          date: localDate(new Date(s.startedAt)),
          startedAt: s.startedAt,
          ...(s.endedAt !== undefined && { endedAt: s.endedAt }),
          running,
          spotName: spotName.get(s.spotId) ?? 'Unknown spot',
          mode: s.mode,
          flights: own.length,
          seconds: own.reduce((sum, f) => sum + secondsOf(f), 0),
          crashes: own.filter((f) => f.crash).length,
          stopMissed: own.filter((f) => f.stopMissed).length,
          skippedChecklist: !running && statusOf(s.preflight) === 'skipped',
        };
      })
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id - a.id);
  }

  async function mergePlan(aId: number, bId: number): Promise<{ keep: SessionRow; drop: SessionRow }> {
    if (aId === bId) throw new Error('Pick two different sessions');
    const [a, b] = await Promise.all([db.sessions.get(aId), db.sessions.get(bId)]);
    if (!a || !b) throw new Error('That session was not found');
    if (a.endedAt === undefined || b.endedAt === undefined) throw new Error('End the running session first');
    if (localDate(new Date(a.startedAt)) !== localDate(new Date(b.startedAt))) throw new Error('Only sessions of the same day can merge');
    const [keep, drop] = (a.startedAt.localeCompare(b.startedAt) || a.id - b.id) <= 0 ? [a, b] : [b, a];
    return { keep, drop };
  }

  async function previewOf(keep: SessionRow, drop: SessionRow): Promise<MergePreview> {
    const [flights, weather, spots] = await Promise.all([
      db.flights.where('sessionId').equals(drop.id).count(),
      db.weatherChecks.where('sessionId').equals(drop.id).count(),
      db.spots.bulkGet([keep.spotId, drop.spotId]),
    ]);
    const dropped: string[] = [];
    if (drop.spotId !== keep.spotId) dropped.push(`Spot: ${spots[1]?.name ?? 'Unknown spot'}`);
    if (drop.mode !== keep.mode) dropped.push(`Mode: ${drop.mode === 'part107' ? 'Part 107' : 'Recreational'}`);
    if (drop.authorization && drop.authorization !== keep.authorization) dropped.push(`Authorization: ${drop.authorization}`);
    if (drop.purpose && drop.purpose !== keep.purpose) dropped.push(`Purpose: ${drop.purpose}`);
    if (drop.preflight) {
      const ticked = drop.preflight.items.filter((i) => i.tickedAt !== undefined).length;
      dropped.push(`Preflight check (${ticked} of ${drop.preflight.items.length} ticked)`);
    }
    return { keepId: keep.id, dropId: drop.id, flights, weatherChecks: weather, dropped };
  }

  return {
    /** Sessions newest first, for the Flights tab. */
    sessionList: listSessions,

    /** A session's page; undefined when it doesn't exist. */
    async sessionPage(id: number): Promise<SessionPage | undefined> {
      return db.transaction('r', [db.sessions, db.spots, db.flights, db.aircraft, db.packs, db.weatherChecks], async () => {
        const session = await db.sessions.get(id);
        if (!session) return undefined;
        const [spot, flights, weather, all] = await Promise.all([db.spots.get(session.spotId), field.sessionFlights(id), field.weatherChecks(id), db.sessions.toArray()]);
        flights.reverse(); // oldest first
        const finished = flights.filter((f) => f.durationSeconds !== undefined);
        const lines = <K extends string | number>(key: (f: FlightView) => K, name: (f: FlightView) => string): PageLine[] => {
          const map = new Map<K, PageLine>();
          for (const f of flights) {
            const k = key(f);
            const line = map.get(k) ?? { key: k as number, name: name(f), flights: 0, seconds: 0 };
            map.set(k, { ...line, flights: line.flights + 1, seconds: line.seconds + (f.durationSeconds ?? 0) });
          }
          return [...map.values()];
        };
        const day = localDate(new Date(session.startedAt));
        const sameDay = all
          .filter((s) => s.id !== id && s.endedAt !== undefined && localDate(new Date(s.startedAt)) === day)
          .sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id - b.id);
        const spotsById = new Map((await db.spots.toArray()).map((s) => [s.id, s.name]));
        const counts = new Map<number, number>();
        for (const s of sameDay) counts.set(s.id, await db.flights.where('sessionId').equals(s.id).count());
        return {
          id,
          mode: session.mode,
          startedAt: session.startedAt,
          ...(session.endedAt !== undefined && { endedAt: session.endedAt }),
          running: session.endedAt === undefined,
          spot: spot ?? { id: session.spotId, name: 'Unknown spot', addedAt: session.startedAt },
          ...(session.authorization && { authorization: session.authorization }),
          ...(session.purpose && { purpose: session.purpose }),
          weather,
          ...(session.preflight && {
            preflight: {
              mode: session.preflight.mode,
              status: statusOf(session.preflight),
              items: session.preflight.items,
              openedAt: session.preflight.openedAt,
              ...(session.preflight.passedAt && { passedAt: session.preflight.passedAt }),
            },
          }),
          flights,
          totals: {
            flights: flights.length,
            seconds: finished.reduce((sum, f) => sum + (f.durationSeconds ?? 0), 0),
            longestSeconds: finished.reduce((max, f) => Math.max(max, f.durationSeconds ?? 0), 0),
            crashes: flights.filter((f) => f.crash).length,
            stopMissed: flights.filter((f) => f.stopMissed).length,
          },
          packs: lines((f) => f.pack.number, (f) => `Pack ${f.pack.number}`).sort((a, b) => a.key - b.key),
          aircraft: lines((f) => f.aircraft.id, (f) => f.aircraft.name).sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name)),
          mergeWith: sameDay.map((s) => ({ id: s.id, startedAt: s.startedAt, spotName: spotsById.get(s.spotId) ?? 'Unknown spot', flights: counts.get(s.id) ?? 0 })),
        };
      });
    },

    /** One flight with its session, for the flight's detail page. */
    async flightDetail(id: number): Promise<FlightDetail | undefined> {
      return db.transaction('r', [db.sessions, db.spots, db.flights, db.aircraft, db.packs], async () => {
        const row = await db.flights.get(id);
        if (!row) return undefined;
        const session = await db.sessions.get(row.sessionId);
        const flight = (await field.sessionFlights(row.sessionId)).find((f) => f.id === id);
        if (!session || !flight) return undefined;
        const spot = await db.spots.get(session.spotId);
        return {
          flight,
          session: { id: session.id, spotName: spot?.name ?? 'Unknown spot', mode: session.mode, startedAt: session.startedAt, running: session.endedAt === undefined },
          isLatest: (await isLatestOf(row, 'aircraftId')) || (await isLatestOf(row, 'packId')),
        };
      });
    },

    /**
     * Adds a finished flight to a session (a past one, or the running one): an aircraft, a pack, a start and an
     * end or a duration. Charge states and pack cycles stay as they are.
     */
    async addFlight(input: NewFlight): Promise<number> {
      return db.transaction('rw', [db.sessions, db.flights, db.aircraft, db.packs], async () => {
        const mode = await sessionMode(input.sessionId);
        await requirePackAndAircraft(input.aircraftId, input.packId);
        if (input.endedAt === undefined && input.durationSeconds === undefined) throw new Error('Give an end time or a duration');
        const when = times(input);
        const base: FlightRow = {
          id: 0,
          sessionId: input.sessionId,
          aircraftId: input.aircraftId,
          packId: input.packId,
          startedAt: when.startedAt,
          endedAt: when.endedAt,
          crash: input.crash === true,
          note: (input.note ?? '').trim(),
          startedOn: input.startedOn ?? 'charged',
        };
        const { id: _id, ...unsaved } = base;
        const id = (await db.flights.add(unsaved as FlightRow)) as number;
        await db.flights.put(await settleCrash({ ...base, id }, undefined, mode, input.accident));
        return id;
      });
    },

    /**
     * Edits a finished or Stop missed flight: times (or a duration), aircraft, pack, crash flag, note and the
     * recorded charge state at Start. An end time or duration on a Stop missed flight fixes it.
     */
    async editFlight(id: number, edit: FlightEdit): Promise<void> {
      await db.transaction('rw', [db.sessions, db.flights, db.aircraft, db.packs], async () => {
        await applyEdit(id, edit);
      });
    },

    /** Fixes a Stop missed flight: an end time or a duration is required, plus the usual crash flag and note. */
    async fixStopMissed(id: number, fix: Pick<FlightEdit, 'endedAt' | 'durationSeconds' | 'crash' | 'note' | 'accident'>): Promise<void> {
      await db.transaction('rw', [db.sessions, db.flights, db.aircraft, db.packs], async () => {
        const row = await db.flights.get(id);
        if (!row) throw new Error('That flight was not found');
        if (!row.stopMissed) throw new Error('That flight is not Stop missed');
        if (fix.endedAt === undefined && fix.durationSeconds === undefined) throw new Error('Give an end time or a duration');
        await applyEdit(id, fix);
      });
    },

    /** Deletes a finished or Stop missed flight. Pack cycles and charge states stay as they are. */
    async deleteFlight(id: number): Promise<void> {
      await db.transaction('rw', [db.flights, db.maintenance], async () => {
        const row = await db.flights.get(id);
        if (!row) throw new Error('That flight was not found');
        if (isRunning(row)) throw new Error('Stop the running flight first');
        await db.flights.delete(id);
        await unlinkRepairs([id]);
      });
    },

    /** Changes a session's spot, flight mode and Part 107 details. Leaving Part 107 drops its details and accident answers. */
    async editSession(id: number, edit: SessionEdit): Promise<void> {
      await db.transaction('rw', [db.sessions, db.spots, db.flights], async () => {
        const session = await db.sessions.get(id);
        if (!session) throw new Error('That session was not found');
        if (edit.spotId !== undefined && !(await db.spots.get(edit.spotId))) throw new Error('That spot was not found');
        const mode = edit.mode ?? session.mode;
        const { authorization: _a, purpose: _p, ...rest } = session;
        const authorization = mode === 'part107' ? (edit.authorization ?? session.authorization ?? '').trim() : '';
        const purpose = mode === 'part107' ? (edit.purpose ?? session.purpose ?? '').trim() : '';
        await db.sessions.put({
          ...rest,
          spotId: edit.spotId ?? session.spotId,
          mode,
          ...(authorization && { authorization }),
          ...(purpose && { purpose }),
        });
        if (mode !== 'part107' && session.mode === 'part107') {
          await db.flights
            .where('sessionId')
            .equals(id)
            .modify((f) => {
              delete f.accident;
              delete f.reportedOn;
              delete f.reportRef;
            });
        }
      });
    },

    /** Adds a weather check to any session (a past one too), at a time that is not in the future. */
    async addSessionWeather(sessionId: number, picks: WeatherPicks, at: Date): Promise<number> {
      const kept = cleanPicks(picks);
      const when = checkDate(at, 'weather time');
      return db.transaction('rw', db.sessions, db.weatherChecks, async () => {
        if (!(await db.sessions.get(sessionId))) throw new Error('That session was not found');
        return db.weatherChecks.add({ sessionId, at: when!.toISOString(), ...kept } as WeatherCheckRow);
      });
    },

    /** Replaces a weather check's picks (and its time, when given). */
    async editWeatherCheck(id: number, picks: WeatherPicks, at?: Date): Promise<void> {
      const kept = cleanPicks(picks);
      const when = checkDate(at, 'weather time');
      await db.transaction('rw', db.weatherChecks, async () => {
        const row = await db.weatherChecks.get(id);
        if (!row) throw new Error('That weather check was not found');
        await db.weatherChecks.put({ id, sessionId: row.sessionId, at: when?.toISOString() ?? row.at, ...kept } as WeatherCheckRow);
      });
    },

    async deleteWeatherCheck(id: number): Promise<void> {
      await db.weatherChecks.delete(id);
    },

    /** What merging these two same-day sessions would drop; the earlier one stays. */
    async mergePreview(aId: number, bId: number): Promise<MergePreview> {
      const { keep, drop } = await mergePlan(aId, bId);
      return previewOf(keep, drop);
    },

    /**
     * Merges two ended sessions of the same day into the earlier: its spot, mode, Part 107 details and preflight
     * check win, the later one's flights and weather move over, and what is dropped comes back.
     */
    async mergeSessions(aId: number, bId: number): Promise<MergePreview> {
      return db.transaction('rw', [db.sessions, db.spots, db.flights, db.weatherChecks], async () => {
        const { keep, drop } = await mergePlan(aId, bId);
        const preview = await previewOf(keep, drop);
        await db.flights.where('sessionId').equals(drop.id).modify({ sessionId: keep.id });
        await db.weatherChecks.where('sessionId').equals(drop.id).modify({ sessionId: keep.id });
        const later = drop.endedAt! > keep.endedAt! ? drop : keep;
        await db.sessions.update(keep.id, { endedAt: later.endedAt, endReason: later.endReason, acknowledgedAt: nowIso() });
        await db.sessions.delete(drop.id);
        return preview;
      });
    },

    /**
     * Splits an ended session at a flight: that flight and every later one (with the weather checks from then on)
     * go to a new session with the same spot and mode. The preflight check and Part 107 details stay with the first.
     * Returns the new session's id.
     */
    async splitSession(sessionId: number, atFlightId: number): Promise<number> {
      return db.transaction('rw', [db.sessions, db.flights, db.weatherChecks], async () => {
        const session = await db.sessions.get(sessionId);
        if (!session) throw new Error('That session was not found');
        if (session.endedAt === undefined) throw new Error('End the running session first');
        const flights = (await db.flights.where('sessionId').equals(sessionId).toArray()).sort(ordered);
        const at = flights.findIndex((f) => f.id === atFlightId);
        if (at < 0) throw new Error('That flight is not in this session');
        if (at === 0) throw new Error('Pick a flight after the first one to split at');
        const first = flights.slice(0, at);
        const second = flights.slice(at);
        const splitAt = second[0].startedAt;
        const lastOf = (list: FlightRow[]) => list.reduce((end, f) => [end, f.startedAt, f.endedAt ?? f.startedAt].reduce((a, b) => (a > b ? a : b)), '');
        const firstEnd = [session.resumedAt ?? session.startedAt, lastOf(first)].reduce((a, b) => (a > b ? a : b));
        // The new session slots in right after this one, so "newest session" keeps meaning the latest one flown.
        const next = await db.sessions.where(':id').above(sessionId).first();
        const { id: _id, preflight: _p, authorization: _a, purpose: _u, resumedAt: _r, ...rest } = session;
        const created = {
          ...rest,
          startedAt: splitAt,
          acknowledgedAt: nowIso(),
          ...(next !== undefined && { id: (sessionId + next.id) / 2 }),
        } as SessionRow;
        const newId = (await db.sessions.add(created)) as number;
        await db.sessions.update(sessionId, { endedAt: firstEnd, endReason: 'end', acknowledgedAt: nowIso() });
        await db.flights.where('id').anyOf(second.map((f) => f.id)).modify({ sessionId: newId });
        await db.weatherChecks.where('sessionId').equals(sessionId).filter((w) => w.at >= splitAt).modify({ sessionId: newId });
        return newId;
      });
    },

    /** Deletes an ended session with its flights, weather checks, preflight check and Part 107 details. */
    async deleteSession(id: number): Promise<void> {
      await db.transaction('rw', [db.sessions, db.flights, db.weatherChecks, db.maintenance], async () => {
        const session = await db.sessions.get(id);
        if (!session) throw new Error('That session was not found');
        if (session.endedAt === undefined) throw new Error('End the running session first');
        await unlinkRepairs((await db.flights.where('sessionId').equals(id).primaryKeys()) as number[]);
        await db.flights.where('sessionId').equals(id).delete();
        await db.weatherChecks.where('sessionId').equals(id).delete();
        await db.sessions.delete(id);
      });
    },
  };
}
