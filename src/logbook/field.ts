import type { AircraftRow, ChargeState, FlightMode, FlightRow, LogbookDb, PackNoteRow, PackRow, SessionRow, SpotRow, WeatherCheckRow } from './db';
import type { Clock } from './index';
import { preflightProgress, type PreflightProgress } from './checklists';
import { enterState, packFlags, type PackFlag } from './pack-health';
import { startSnapshot } from './papers';

export type { AircraftRow, FlightMode, PackRow, SessionEndReason, SpotRow, WeatherCheckRow } from './db';
export { CLOUDS, FLIGHT_MODES, PRECIPITATIONS, TEMPERATURES, VISIBILITIES, WIND_BANDS } from './db';

/** How far from a saved spot the pilot may stand for it to count as "nearest". */
export const NEAREST_SPOT_RANGE_M = 5_000;

export interface NewSpot {
  name: string;
  lat?: number;
  lon?: number;
  metar?: string;
  fria?: boolean;
}

export interface SpotChanges {
  name: string;
  /** Empty or undefined clears the station. */
  metar?: string;
  fria: boolean;
}

/** A saved spot with whether it can still be deleted (no flight was ever flown there). */
export interface SpotListItem extends SpotRow {
  /** Sessions at the spot that have at least one flight; sessions with none don't count. */
  sessionCount: number;
  deletable: boolean;
}

/** The picks of a weather check; leave out what you don't want to record. */
export type WeatherPicks = Partial<Omit<WeatherCheckRow, 'id' | 'sessionId' | 'at'>>;

export interface WeatherCheckView extends WeatherCheckRow {
  /** Under 3 SM or a Low ceiling: shown as "Below 107.51 minimums", never a block. */
  belowMinimums: boolean;
}

/** Whether a weather check's picks fall below the Part 107.51 minimums. */
export const isBelowMinimums = (picks: Pick<WeatherPicks, 'visibility' | 'clouds'>): boolean =>
  picks.visibility === 'under-3sm' || picks.clouds === 'low-ceiling';

const PICK_KEYS = ['wind', 'gusty', 'visibility', 'clouds', 'temperature', 'precipitation'] as const;

/** A METAR station code: 3-4 letters or digits, e.g. KAUS. Returns it upper-cased, or undefined when blank. */
function cleanStation(raw: string | undefined): string | undefined {
  const code = (raw ?? '').trim().toUpperCase();
  if (!code) return undefined;
  if (!/^[A-Z0-9]{3,4}$/.test(code)) throw new Error('A METAR station is 3 or 4 letters or digits, like KAUS');
  return code;
}

/** What starting a session takes: Recreational by default; Part 107 adds its details; either may carry a first weather check. */
export interface StartSessionInput {
  spotId: number;
  mode?: SessionRow['mode'];
  /** Part 107 only. */
  authorization?: string;
  /** Part 107 only: the purpose or client. */
  purpose?: string;
  /** An optional first weather check, taken now. */
  weather?: WeatherPicks;
  /** When that weather check was taken; defaults to now. */
  weatherAt?: Date;
}

/** What Stop records. Every field is optional: Stop is one tap away from "no crash, no note, now". */
export interface StopInput {
  crash?: boolean;
  /** Part 107 crashes only: "Anyone hurt, or over $500 damage to other property?" Defaults to No. */
  accident?: boolean;
  /** "Pack puffed": saves a Puffed note on the flight's pack, which flags it. */
  packPuffed?: boolean;
  note?: string;
  /** Defaults to now; never before the start or in the future. */
  endedAt?: Date;
}

/** One pack in the Start picker: fitting packs come first. */
export type PickerPack = PackRow & { fit: boolean; lastFlownAt?: string; /** Puffed or Damaged until OK again: Start warns and never suggests it. */ flag?: PackFlag };

export interface StartSuggestion {
  aircraft?: AircraftRow;
  /** The pack Start would use: undefined when no Charged or Used pack fits the aircraft. */
  pack?: PickerPack;
  /** Every non-retired pack, fitting ones first. */
  packs: PickerPack[];
}

export interface FlightView {
  id: number;
  sessionId: number;
  aircraft: Pick<AircraftRow, 'id' | 'name'>;
  pack: Pick<PackRow, 'number' | 'chargeState'>;
  /** ISO times; the running flight has no `endedAt`. */
  startedAt: string;
  endedAt?: string;
  durationSeconds?: number;
  crash: boolean;
  /** The session's flight mode, so Stop can ask the Part 107 question and Fly can show the answer. */
  mode: FlightMode;
  /** Part 107 crash: the reporting answer (Yes is a reportable accident); absent otherwise. */
  accident?: boolean;
  /** Local date the accident was reported, if it was. */
  reportedOn?: string;
  note: string;
  /** The pack's charge state at Start: 'used' or 'storage' earns a light warning, never a block. */
  startedOn: ChargeState;
  /** Whether the pack is currently marked as fitting the aircraft. */
  fits: boolean;
  /** Left running at a stale close: no end time, its pack went to Used. */
  stopMissed: boolean;
}

export interface SessionView {
  id: number;
  mode: SessionRow['mode'];
  startedAt: string;
  spot: SpotRow;
  authorization?: string;
  purpose?: string;
  /** Weather checks of the session, oldest first. */
  weather: WeatherCheckView[];
  /** The preflight check's progress; absent until the checklist is first opened. */
  preflight?: PreflightProgress;
}

/** What Fly and the running-flight bar show: the running session, its running flight and its finished flights. */
export interface FieldState {
  session?: SessionView;
  flight?: FlightView;
  /** Finished flights of the running session, newest first. */
  flights: FlightView[];
}

const STATE_RANK: Record<ChargeState, number> = { charged: 0, used: 1, storage: 2, retired: 3 };
const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export function fieldCommands(db: LogbookDb, clock: Clock) {
  const nowIso = () => clock.now().toISOString();

  /** The one session without an end, if any. Sessions never overlap, so the newest is the only candidate. */
  const runningSession = async (): Promise<SessionRow | undefined> => {
    const last = await db.sessions.orderBy('id').last();
    return last && last.endedAt === undefined ? last : undefined;
  };
  const runningFlightRow = async (sessionId: number): Promise<FlightRow | undefined> =>
    (await db.flights.where('sessionId').equals(sessionId).filter((f) => f.endedAt === undefined && !f.stopMissed).first());

  /** Writes the stop into the running flight and sets its pack to Used, inside the caller's transaction. */
  async function stopRunning(flight: FlightRow, input: StopInput): Promise<void> {
    const now = clock.now();
    const ended = input.endedAt ?? now;
    if (Number.isNaN(ended.getTime())) throw new Error('That end time is not a time');
    if (ended.getTime() < new Date(flight.startedAt).getTime()) throw new Error("The flight can't end before it started");
    if (ended.getTime() > now.getTime()) throw new Error("The flight can't end later than now");
    const crash = input.crash === true;
    // a Part 107 crash records the reporting answer (No unless given); a Recreational one never asks
    const session = crash ? await db.sessions.get(flight.sessionId) : undefined;
    await db.flights.update(flight.id, {
      endedAt: ended.toISOString(),
      crash,
      note: (input.note ?? '').trim(),
      accident: session?.mode === 'part107' ? input.accident === true : undefined,
    });
    // Stop sets Used; Charged -> Used, Used -> Used and Storage -> Used add no cycle.
    const pack = await db.packs.get(flight.packId);
    if (pack) await db.packs.update(pack.number, enterState(pack, 'used', now.toISOString()));
    if (input.packPuffed) await db.packNotes.add({ packId: flight.packId, at: ended.toISOString(), kind: 'puffed', text: '' } as PackNoteRow);
  }

  async function view(row: FlightRow, aircraft: Map<number, AircraftRow>, packs: Map<number, PackRow>, mode: FlightMode): Promise<FlightView> {
    const pack = packs.get(row.packId);
    const craft = aircraft.get(row.aircraftId);
    const ended = row.endedAt ? new Date(row.endedAt).getTime() : undefined;
    return {
      id: row.id,
      sessionId: row.sessionId,
      aircraft: { id: row.aircraftId, name: craft?.name ?? 'Unknown aircraft' },
      pack: { number: row.packId, chargeState: pack?.chargeState ?? row.startedOn },
      startedAt: row.startedAt,
      ...(row.endedAt !== undefined && { endedAt: row.endedAt }),
      ...(ended !== undefined && { durationSeconds: Math.round((ended - new Date(row.startedAt).getTime()) / 1000) }),
      crash: row.crash,
      mode,
      ...(row.accident !== undefined && { accident: row.accident }),
      ...(row.reportedOn !== undefined && { reportedOn: row.reportedOn }),
      note: row.note,
      startedOn: row.startedOn,
      fits: pack?.fits.includes(row.aircraftId) ?? false,
      stopMissed: row.stopMissed === true,
    };
  }

  async function flightsOf(sessionId: number): Promise<FlightView[]> {
    const rows = await db.flights.where('sessionId').equals(sessionId).toArray();
    const [aircraft, packs] = await Promise.all([db.aircraft.toArray(), db.packs.toArray()]);
    const aircraftById = new Map(aircraft.map((a) => [a.id, a]));
    const packsByNumber = new Map(packs.map((p) => [p.number, p]));
    const mode = (await db.sessions.get(sessionId))?.mode ?? 'recreational';
    rows.sort((a, b) => b.startedAt.localeCompare(a.startedAt) || b.id - a.id);
    return Promise.all(rows.map((row) => view(row, aircraftById, packsByNumber, mode)));
  }

  const cleanPicks = (picks: WeatherPicks): WeatherPicks => {
    const kept: Record<string, unknown> = {};
    for (const key of PICK_KEYS) if (picks[key] !== undefined && (key !== 'gusty' || picks.gusty)) kept[key] = picks[key];
    return kept as WeatherPicks;
  };

  /** Inside the caller's transaction (sessions, weatherChecks). */
  async function addWeather(sessionId: number, picks: WeatherPicks, at?: Date): Promise<number> {
    const kept = cleanPicks(picks);
    if (Object.keys(kept).length === 0) throw new Error('Pick at least one thing about the weather');
    const now = clock.now();
    const when = at ?? now;
    if (Number.isNaN(when.getTime())) throw new Error('That weather time is not a time');
    if (when.getTime() > now.getTime()) throw new Error("A weather check can't be later than now");
    const session = await db.sessions.get(sessionId);
    if (!session) throw new Error('That session was not found');
    if (session.endedAt !== undefined) throw new Error('That session has ended');
    return db.weatherChecks.add({ sessionId, at: when.toISOString(), ...kept } as WeatherCheckRow);
  }

  async function weatherOf(sessionId: number): Promise<WeatherCheckView[]> {
    const rows = await db.weatherChecks.where('sessionId').equals(sessionId).toArray();
    rows.sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id);
    return rows.map((row) => ({ ...row, belowMinimums: isBelowMinimums(row) }));
  }

  return {
    async addSpot(input: NewSpot): Promise<number> {
      const name = input.name.trim();
      if (!name) throw new Error('A name is needed');
      const located = input.lat !== undefined && input.lon !== undefined;
      if (located && !(Math.abs(input.lat!) <= 90 && Math.abs(input.lon!) <= 180)) throw new Error('Those coordinates are off the map');
      const metar = cleanStation(input.metar);
      return db.spots.add({
        name,
        ...(located && { lat: input.lat, lon: input.lon }),
        ...(metar && { metar }),
        ...(input.fria && { fria: true }),
        addedAt: nowIso(),
      } as SpotRow);
    },

    /** Saved spots, A-Z. */
    async spots(): Promise<SpotRow[]> {
      return (await db.spots.toArray()).sort((a, b) => collator.compare(a.name, b.name));
    },

    /** Edits a spot's name, METAR station and FRIA tick. */
    async updateSpot(id: number, changes: SpotChanges): Promise<void> {
      const name = changes.name.trim();
      if (!name) throw new Error('A name is needed');
      const metar = cleanStation(changes.metar);
      await db.transaction('rw', db.spots, async () => {
        const spot = await db.spots.get(id);
        if (!spot) throw new Error('That spot was not found');
        const { metar: _m, fria: _f, ...rest } = spot;
        await db.spots.put({ ...rest, name, ...(metar && { metar }), ...(changes.fria && { fria: true }) });
      });
    },

    /** Spots A-Z with how many sessions with flights each has; only a spot with none can be deleted. */
    async spotList(): Promise<SpotListItem[]> {
      return db.transaction('r', db.spots, db.sessions, db.flights, async () => {
        const flown = new Set(await db.flights.orderBy('sessionId').uniqueKeys());
        const counts = new Map<number, number>();
        for (const session of await db.sessions.toArray()) {
          if (flown.has(session.id)) counts.set(session.spotId, (counts.get(session.spotId) ?? 0) + 1);
        }
        return (await db.spots.toArray())
          .sort((a, b) => collator.compare(a.name, b.name))
          .map((spot) => ({ ...spot, sessionCount: counts.get(spot.id) ?? 0, deletable: !counts.has(spot.id) }));
      });
    },

    async spot(id: number): Promise<SpotRow | undefined> {
      return db.spots.get(id);
    },

    /**
     * Deletes a spot where nothing was flown, with its empty sessions (started by mistake) and their weather checks.
     * A spot with flights is kept (the screen hides Delete); one with a running session waits for End.
     */
    async deleteSpot(id: number): Promise<void> {
      await db.transaction('rw', [db.spots, db.sessions, db.flights, db.weatherChecks], async () => {
        if (!(await db.spots.get(id))) throw new Error('That spot was not found');
        const sessions = await db.sessions.where('spotId').equals(id).toArray();
        const ids = sessions.map((session) => session.id);
        if ((await db.flights.where('sessionId').anyOf(ids).count()) > 0) throw new Error('Flights were flown at this spot, so it is kept');
        if (sessions.some((session) => session.endedAt === undefined)) throw new Error('End the session at this spot first');
        await db.weatherChecks.where('sessionId').anyOf(ids).delete();
        await db.sessions.bulkDelete(ids);
        await db.spots.delete(id);
      });
    },

    /**
     * Adds a weather check (now unless `at` is given: never in the future) to the running session.
     * Needs at least one pick. Nothing is ever blocked by its content.
     */
    async addWeatherCheck(picks: WeatherPicks, at?: Date): Promise<number> {
      return db.transaction('rw', db.sessions, db.weatherChecks, async () => {
        const session = await runningSession();
        if (!session) throw new Error('Start a session first');
        return addWeather(session.id, picks, at);
      });
    },

    /** A session's weather checks, oldest first, each with its below-minimums note. */
    async weatherChecks(sessionId: number): Promise<WeatherCheckView[]> {
      return weatherOf(sessionId);
    },

    /** The saved spot closest to a position, if one with coordinates lies within range. The screen supplies the GPS fix. */
    async nearestSpot(lat: number, lon: number): Promise<SpotRow | undefined> {
      const rows = (await db.spots.toArray()).filter((s) => s.lat !== undefined && s.lon !== undefined);
      const scored = rows
        .map((spot) => ({ spot, metres: distanceMetres(lat, lon, spot.lat!, spot.lon!) }))
        .filter((s) => s.metres <= NEAREST_SPOT_RANGE_M)
        .sort((a, b) => a.metres - b.metres);
      return scored[0]?.spot;
    },

    /**
     * Starts a Recreational session at a spot and returns its id. A session already running at that spot
     * is kept; one at another spot ends now (reason 'another-spot'). A running flight must be stopped first.
     */
    async startSession(input: StartSessionInput): Promise<number> {
      const mode = input.mode ?? 'recreational';
      const part107 = mode === 'part107';
      const authorization = part107 ? (input.authorization ?? '').trim() : '';
      const purpose = part107 ? (input.purpose ?? '').trim() : '';
      return db.transaction('rw', [db.spots, db.sessions, db.flights, db.weatherChecks], async () => {
        if (!(await db.spots.get(input.spotId))) throw new Error('That spot was not found');
        const running = await runningSession();
        if (running) {
          if (running.spotId === input.spotId && running.mode === mode) return running.id;
          if (await runningFlightRow(running.id)) throw new Error('Stop the running flight before starting a session somewhere else');
          await db.sessions.update(running.id, { endedAt: nowIso(), endReason: 'another-spot' });
        }
        const id = await db.sessions.add({
          spotId: input.spotId,
          mode,
          startedAt: nowIso(),
          ...(authorization && { authorization }),
          ...(purpose && { purpose }),
        } as SessionRow);
        if (input.weather && Object.keys(cleanPicks(input.weather)).length > 0) await addWeather(id, input.weather, input.weatherAt);
        return id;
      });
    },

    /**
     * Ends the running session. A running flight is stopped first with `stop` (end time defaults to now),
     * in the same transaction: if the stop details are wrong, nothing changes.
     */
    async endSession(stop: StopInput = {}): Promise<void> {
      await db.transaction('rw', db.sessions, db.flights, db.packs, db.packNotes, async () => {
        const session = await runningSession();
        if (!session) throw new Error('There is no session to end');
        const flight = await runningFlightRow(session.id);
        if (flight) await stopRunning(flight, stop);
        await db.sessions.update(session.id, { endedAt: nowIso(), endReason: 'end' });
      });
    },

    /** When and why a session ended; undefined while it runs or if it doesn't exist. */
    async sessionEnd(id: number): Promise<{ endedAt: string; reason: SessionRow['endReason'] } | undefined> {
      const row = await db.sessions.get(id);
      return row?.endedAt === undefined ? undefined : { endedAt: row.endedAt, reason: row.endReason };
    },

    /** A session's flights, newest first. */
    sessionFlights: flightsOf,

    /** Starts a flight in the running session. Never blocked by charge state or fit; the screen warns. */
    async startFlight(input: { aircraftId: number; packId: number }): Promise<number> {
      return db.transaction('rw', [db.sessions, db.flights, db.aircraft, db.packs, db.settings, db.gear], async () => {
        const session = await runningSession();
        if (!session) throw new Error('Start a session first');
        if (await runningFlightRow(session.id)) throw new Error('A flight is already running');
        const [aircraft, pack] = await Promise.all([db.aircraft.get(input.aircraftId), db.packs.get(input.packId)]);
        if (!aircraft) throw new Error('That aircraft was not found');
        if (!pack) throw new Error('That pack was not found');
        if (aircraft.retired) throw new Error('That aircraft is retired');
        if (pack.chargeState === 'retired') throw new Error('That pack is retired');
        return db.flights.add({
          sessionId: session.id,
          aircraftId: input.aircraftId,
          packId: input.packId,
          startedAt: nowIso(),
          crash: false,
          note: '',
          startedOn: pack.chargeState,
          ...(await startSnapshot(db, aircraft, session.mode)),
        } as FlightRow);
      });
    },

    /** Stops the running flight: end time, crash flag and note, and the pack goes to Used, in one transaction. */
    async stopFlight(input: StopInput): Promise<void> {
      await db.transaction('rw', db.sessions, db.flights, db.packs, db.packNotes, async () => {
        const session = await runningSession();
        const flight = session && (await runningFlightRow(session.id));
        if (!flight) throw new Error('There is no flight to stop');
        await stopRunning(flight, input);
      });
    },

    /** "Fits <aircraft> from now on": adds the aircraft to the pack's fits. Doing it twice changes nothing. */
    async addPackFit(packNumber: number, aircraftId: number): Promise<void> {
      await db.transaction('rw', db.packs, async () => {
        const pack = await db.packs.get(packNumber);
        if (!pack) throw new Error('That pack was not found');
        if (pack.fits.includes(aircraftId)) return;
        await db.packs.update(packNumber, { fits: [...pack.fits, aircraftId].sort((a, b) => a - b) });
      });
    },

    /**
     * What Start would use. The aircraft is the one asked for, else the last flown, else the first by name.
     * The pack is the least recently flown Charged pack that fits it (never flown counts as longest ago),
     * falling back to a fitting Used pack. `packs` is the picker: fitting first, then by charge state.
     */
    async startSuggestion(aircraftId?: number): Promise<StartSuggestion> {
      return db.transaction('r', db.aircraft, db.packs, db.flights, db.packNotes, async () => {
        const flags = await packFlags(db);
        const active = (await db.aircraft.toArray())
          .filter((a) => !a.retired)
          .sort((a, b) => collator.compare(a.name, b.name));
        const lastFlight = await db.flights.orderBy('id').last();
        const aircraft =
          active.find((a) => a.id === aircraftId) ??
          (aircraftId === undefined ? active.find((a) => a.id === lastFlight?.aircraftId) : undefined) ??
          active[0];

        const lastFlown = new Map<number, string>();
        for (const flight of await db.flights.toArray()) {
          if (flight.startedAt === undefined) continue;
          const seen = lastFlown.get(flight.packId);
          if (seen === undefined || flight.startedAt > seen) lastFlown.set(flight.packId, flight.startedAt);
        }
        const packs: PickerPack[] = (await db.packs.toArray())
          .filter((p) => p.chargeState !== 'retired')
          .map((p) => ({
            ...p,
            fit: aircraft !== undefined && p.fits.includes(aircraft.id),
            ...(flags.has(p.number) && { flag: flags.get(p.number) }),
            ...(lastFlown.has(p.number) && { lastFlownAt: lastFlown.get(p.number) }),
          }))
          .sort(
            (a, b) =>
              Number(b.fit) - Number(a.fit) ||
              STATE_RANK[a.chargeState] - STATE_RANK[b.chargeState] ||
              (a.lastFlownAt ?? '').localeCompare(b.lastFlownAt ?? '') ||
              a.number - b.number,
          );
        const pack = packs.find((p) => p.fit && !p.flag && (p.chargeState === 'charged' || p.chargeState === 'used'));
        return { aircraft, pack, packs };
      });
    },

    /** The running session, its running flight (restored from the stored start time) and its finished flights. */
    async fieldState(): Promise<FieldState> {
      return db.transaction('r', [db.sessions, db.spots, db.flights, db.aircraft, db.packs, db.weatherChecks], async () => {
        const session = await runningSession();
        if (!session) return { flights: [] };
        const spot = await db.spots.get(session.spotId);
        const all = await flightsOf(session.id);
        return {
          session: {
            id: session.id,
            mode: session.mode,
            startedAt: session.startedAt,
            ...(session.preflight && { preflight: preflightProgress(session.preflight) }),
            spot: spot ?? { id: session.spotId, name: 'Unknown spot', addedAt: session.startedAt },
            ...(session.authorization && { authorization: session.authorization }),
            ...(session.purpose && { purpose: session.purpose }),
            weather: await weatherOf(session.id),
          },
          flight: all.find((f) => f.endedAt === undefined && !f.stopMissed),
          flights: all.filter((f) => f.endedAt !== undefined || f.stopMissed),
        };
      });
    },
  };
}

/** Great-circle distance in metres. */
function distanceMetres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(a));
}
