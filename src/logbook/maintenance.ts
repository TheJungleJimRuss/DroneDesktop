import { MAINTENANCE_KINDS, type FlightRow, type LogbookDb, type MaintenanceKind, type MaintenanceRow } from './db';
import { localDate } from './crashes';
import type { Clock } from './index';

export { MAINTENANCE_KINDS };
export type { MaintenanceKind };

/** An aircraft comes due for inspection after this many flights since its last Inspection entry (or since it was added). */
export const INSPECTION_EVERY = 25;

const MAX_TEXT = 300;

export type MaintenanceEntry = MaintenanceRow;
export type MaintenanceTarget = { aircraftId: number; gearId?: never } | { gearId: number; aircraftId?: never };

export interface MaintenanceInput {
  /** Local date, YYYY-MM-DD; never in the future. */
  date: string;
  kind: MaintenanceKind;
  note?: string;
  parts?: string;
  /** Aircraft only: the crashed flight this entry repairs or checks. */
  flightId?: number;
}

export type MaintenancePatch = Partial<Pick<MaintenanceInput, 'date' | 'kind' | 'note' | 'parts'>>;

export interface AircraftTotals {
  flights: number;
  airtimeSeconds: number;
  flightsSinceInspection: number;
}

/** A crashed flight on an aircraft's timeline, with the entries linked to it. */
export interface CrashTimelineItem {
  type: 'crash';
  flightId: number;
  /** Local date the flight ended, YYYY-MM-DD. */
  date: string;
  /** ISO end time. */
  at: string;
  packId: number;
  repairs: MaintenanceEntry[];
}

export interface EntryTimelineItem {
  type: 'entry';
  entry: MaintenanceEntry;
}

export type TimelineItem = CrashTimelineItem | EntryTimelineItem;

export interface AircraftHistory {
  totals: AircraftTotals;
  /** Newest first. */
  timeline: TimelineItem[];
}

export interface GearHistory {
  timeline: EntryTimelineItem[];
}

/** The instant an Inspection entry counts from: its add time on the day it was added, the end of its date if backdated. */
function inspectionBaseline(entry: MaintenanceRow): string {
  if (localDate(new Date(entry.at)) === entry.date) return entry.at;
  const [y, m, d] = entry.date.split('-').map(Number);
  return new Date(y, m - 1, d + 1).toISOString();
}

/** Flights since each aircraft's last Inspection entry, or since it was added. Keyed by aircraft id, every aircraft present. */
export async function flightsSinceInspection(db: LogbookDb): Promise<Map<number, number>> {
  const [aircraft, entries, flights] = await Promise.all([
    db.aircraft.toArray(),
    db.maintenance.filter((m) => m.kind === 'inspection' && m.aircraftId !== undefined).toArray(),
    db.flights.toArray(),
  ]);
  const baseline = new Map<number, string>();
  for (const a of aircraft) baseline.set(a.id, a.addedAt);
  const latest = new Map<number, string>();
  for (const e of entries) {
    const at = inspectionBaseline(e);
    const best = latest.get(e.aircraftId!);
    if (best === undefined || at > best) latest.set(e.aircraftId!, at);
  }
  const counts = new Map<number, number>();
  for (const a of aircraft) counts.set(a.id, 0);
  for (const f of flights) {
    if (!counts.has(f.aircraftId)) continue;
    const latestAt = latest.get(f.aircraftId);
    const counted = latestAt !== undefined ? f.startedAt > latestAt : f.startedAt >= baseline.get(f.aircraftId)!;
    if (counted) counts.set(f.aircraftId, counts.get(f.aircraftId)! + 1);
  }
  return counts;
}

/** Newest first: by date, then by when it was added, then by id. */
const newestEntryFirst = (a: MaintenanceRow, b: MaintenanceRow): number =>
  b.date.localeCompare(a.date) || (b.at ?? '').localeCompare(a.at ?? '') || b.id - a.id;

export function maintenanceCommands(db: LogbookDb, clock: Clock) {
  const validDate = (date: string): string => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) throw new Error('That is not a date');
    if (date > localDate(clock.now())) throw new Error("The entry can't be dated later than today");
    return date;
  };
  const validKind = (kind: string): MaintenanceKind => {
    if (!(MAINTENANCE_KINDS as readonly string[]).includes(kind)) throw new Error('Pick a kind of entry');
    return kind as MaintenanceKind;
  };
  const text = (value: string | undefined) => (value ?? '').trim().slice(0, MAX_TEXT);

  /** A crash this aircraft finished, which an entry may link to. */
  async function linkable(aircraftId: number, flightId: number): Promise<FlightRow> {
    const flight = await db.flights.get(flightId);
    if (!flight || flight.aircraftId !== aircraftId || !flight.crash || flight.endedAt === undefined) {
      throw new Error("That is not one of this aircraft's crashes");
    }
    return flight;
  }

  return {
    /** Adds an entry to an aircraft or gear. Returns its id. */
    async addMaintenanceEntry(target: MaintenanceTarget, input: MaintenanceInput): Promise<number> {
      const date = validDate(input.date);
      const kind = validKind(input.kind);
      return db.transaction('rw', db.aircraft, db.gear, db.flights, db.maintenance, async () => {
        if (target.aircraftId !== undefined) {
          if (!(await db.aircraft.get(target.aircraftId))) throw new Error('That aircraft was not found');
          if (input.flightId !== undefined) await linkable(target.aircraftId, input.flightId);
        } else {
          if (!(await db.gear.get(target.gearId))) throw new Error('That gear was not found');
          if (input.flightId !== undefined) throw new Error("Gear has no flights, so an entry can't link to a crash");
        }
        const parts = text(input.parts);
        return db.maintenance.add({
          ...(target.aircraftId !== undefined ? { aircraftId: target.aircraftId } : { gearId: target.gearId }),
          date,
          kind,
          note: text(input.note),
          ...(parts && { parts }),
          ...(input.flightId !== undefined && { flightId: input.flightId }),
          at: clock.now().toISOString(),
        } as Omit<MaintenanceRow, 'id'> as MaintenanceRow);
      }) as Promise<number>;
    },

    /** Edits an entry's date, kind, note or parts. Its item and crash link stay. */
    async editMaintenanceEntry(id: number, patch: MaintenancePatch): Promise<void> {
      await db.transaction('rw', db.maintenance, async () => {
        const row = await db.maintenance.get(id);
        if (!row) throw new Error('That entry was not found');
        const parts = patch.parts !== undefined ? text(patch.parts) : row.parts;
        const { parts: _old, ...rest } = row;
        await db.maintenance.put({
          ...rest,
          ...(patch.date !== undefined && { date: validDate(patch.date) }),
          ...(patch.kind !== undefined && { kind: validKind(patch.kind) }),
          ...(patch.note !== undefined && { note: text(patch.note) }),
          ...(parts && { parts }),
        });
      });
    },

    /** Deletes an entry. A deleted Inspection gives back the earlier count; a deleted link brings the crash check back. */
    async deleteMaintenanceEntry(id: number): Promise<void> {
      await db.transaction('rw', db.maintenance, async () => {
        if (!(await db.maintenance.get(id))) throw new Error('That entry was not found');
        await db.maintenance.delete(id);
      });
    },

    /** An aircraft's totals and its newest-first timeline of entries and crashed flights; undefined if it does not exist. */
    async aircraftHistory(aircraftId: number): Promise<AircraftHistory | undefined> {
      return db.transaction('r', db.aircraft, db.flights, db.maintenance, async () => {
        if (!(await db.aircraft.get(aircraftId))) return undefined;
        const [flights, entries, since] = await Promise.all([
          db.flights.where('aircraftId').equals(aircraftId).toArray(),
          db.maintenance.where('aircraftId').equals(aircraftId).toArray(),
          flightsSinceInspection(db),
        ]);
        const airtimeSeconds = flights.reduce(
          (sum, f) => (f.endedAt && !f.stopMissed ? sum + Math.max(0, Math.round((Date.parse(f.endedAt) - Date.parse(f.startedAt)) / 1000)) : sum),
          0,
        );
        const crashes = flights
          .filter((f) => f.crash && f.endedAt !== undefined)
          .map((f): CrashTimelineItem => ({
            type: 'crash',
            flightId: f.id,
            date: localDate(new Date(f.endedAt!)),
            at: f.endedAt!,
            packId: f.packId,
            repairs: entries.filter((e) => e.flightId === f.id).sort(newestEntryFirst),
          }));
        const items: TimelineItem[] = [...entries.map((entry): EntryTimelineItem => ({ type: 'entry', entry })), ...crashes];
        const key = (item: TimelineItem) => (item.type === 'entry' ? [item.entry.date, item.entry.at ?? '', item.entry.id] : [item.date, item.at, item.flightId]) as [string, string, number];
        items.sort((a, b) => {
          const [ad, at, ai] = key(a);
          const [bd, bt, bi] = key(b);
          return bd.localeCompare(ad) || bt.localeCompare(at) || bi - ai;
        });
        return {
          totals: { flights: flights.length, airtimeSeconds, flightsSinceInspection: since.get(aircraftId) ?? 0 },
          timeline: items,
        };
      });
    },

    /** A piece of gear's newest-first entries; undefined if it does not exist. */
    async gearHistory(gearId: number): Promise<GearHistory | undefined> {
      return db.transaction('r', db.gear, db.maintenance, async () => {
        if (!(await db.gear.get(gearId))) return undefined;
        const entries = await db.maintenance.where('gearId').equals(gearId).toArray();
        return { timeline: entries.sort(newestEntryFirst).map((entry): EntryTimelineItem => ({ type: 'entry', entry })) };
      });
    },
  };
}
