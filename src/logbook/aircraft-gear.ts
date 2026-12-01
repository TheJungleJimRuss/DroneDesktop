import type { AircraftKind, AircraftRow, GearCategory, GearRow, LogbookDb } from './db';
import { crashCheckCounts } from './crashes';
import type { Clock } from './index';

export type { AircraftKind, GearCategory } from './db';
import { GEAR_CATEGORIES } from './db';
export { GEAR_CATEGORIES };

/** An aircraft as screens see it; `deletable` is false once it has flights or maintenance entries. */
export interface Aircraft extends AircraftRow {
  deletable: boolean;
  /** Crashes since the aircraft was last checked; above 0 is a crash check. */
  crashChecks: number;
}

export interface Gear extends GearRow {
  deletable: boolean;
}

export const AIRCRAFT_KINDS: readonly AircraftKind[] = ['fpv', 'camera'];

/** The Aircraft & gear page: active items grouped and sorted A–Z, retired ones apart. Empty groups are left out. */
export interface AircraftGearList {
  aircraft: { kind: AircraftKind; items: Aircraft[] }[];
  gear: { category: GearCategory; items: Gear[] }[];
  retired: { aircraft: Aircraft[]; gear: Gear[] };
}

export interface NewAircraft {
  name: string;
  kind: AircraftKind;
  note?: string;
}

export interface NewGear {
  name: string;
  category: GearCategory;
  note?: string;
  /** A RID module's serial number; ignored for other categories. */
  serial?: string;
}

export function aircraftGearCommands(db: LogbookDb, clock: Clock) {
  const withUsage = async (row: AircraftRow): Promise<Aircraft> => ({
    ...row,
    deletable: await aircraftUnused(db, row.id),
    crashChecks: (await crashCheckCounts(db)).aircraft.get(row.id) ?? 0,
  });
  const gearWithUsage = async (row: GearRow): Promise<Gear> => ({ ...row, deletable: await gearUnused(db, row.id) });

  return {
    async addAircraft(input: NewAircraft): Promise<number> {
      return db.aircraft.add({
        name: requireName(input.name),
        kind: input.kind,
        note: (input.note ?? '').trim(),
        retired: false,
        addedAt: clock.now().toISOString(),
      });
    },

    async editAircraft(id: number, patch: Partial<NewAircraft>): Promise<void> {
      found(await db.aircraft.update(id, cleanPatch(patch)), 'aircraft');
    },

    async setAircraftRetired(id: number, retired: boolean): Promise<void> {
      found(await db.aircraft.update(id, { retired }), 'aircraft');
    },

    /** Deletes an aircraft with no history; one with flights or maintenance entries can only be retired. */
    async deleteAircraft(id: number): Promise<void> {
      await db.transaction('rw', db.aircraft, db.flights, db.maintenance, db.packs, async () => {
        if (!(await aircraftUnused(db, id))) throw new InUseError('aircraft');
        await db.aircraft.delete(id);
        // packs no longer fit an aircraft that is gone
        await db.packs.where('fits').equals(id).modify((pack) => {
          pack.fits = pack.fits.filter((fit) => fit !== id);
        });
      });
    },

    /** How many active (not retired) aircraft there are; none means Fly shows "Add your first aircraft". */
    aircraftCount: () => db.aircraft.filter((a) => !a.retired).count(),

    async addGear(input: NewGear): Promise<number> {
      const serial = (input.serial ?? '').trim();
      return db.gear.add({
        name: requireName(input.name),
        category: input.category,
        note: (input.note ?? '').trim(),
        retired: false,
        addedAt: clock.now().toISOString(),
        ...(serial && input.category === 'rid-module' && { serial }),
      });
    },

    async editGear(id: number, patch: Partial<NewGear>): Promise<void> {
      await db.transaction('rw', db.gear, async () => {
        const { serial, ...rest } = cleanPatch(patch);
        found(await db.gear.update(id, rest), 'gear');
        const row = (await db.gear.get(id))!;
        const next = (serial ?? row.serial ?? '').trim();
        // only a RID module keeps a serial
        await db.gear.update(id, { serial: row.category === 'rid-module' && next ? next : undefined });
      });
    },

    async setGearRetired(id: number, retired: boolean): Promise<void> {
      found(await db.gear.update(id, { retired }), 'gear');
    },

    /** Deletes gear with no maintenance entries; otherwise it can only be retired. */
    async deleteGear(id: number): Promise<void> {
      await db.transaction('rw', db.gear, db.maintenance, async () => {
        if (!(await gearUnused(db, id))) throw new InUseError('gear');
        await db.gear.delete(id);
      });
    },

    async gear(id: number): Promise<Gear | undefined> {
      const row = await db.gear.get(id);
      return row && gearWithUsage(row);
    },

    async aircraftGearList(): Promise<AircraftGearList> {
      return db.transaction('r', [db.aircraft, db.gear, db.flights, db.maintenance], async () => {
        const crashes = (await crashCheckCounts(db)).aircraft;
        const [aircraftRows, gearRows, flown, maintainedAircraft, maintainedGear] = await Promise.all([
          db.aircraft.toArray(),
          db.gear.toArray(),
          db.flights.orderBy('aircraftId').uniqueKeys(),
          db.maintenance.orderBy('aircraftId').uniqueKeys(),
          db.maintenance.orderBy('gearId').uniqueKeys(),
        ]);
        const usedAircraft = new Set([...flown, ...maintainedAircraft]);
        const usedGear = new Set(maintainedGear);
        const aircraft = byName(aircraftRows).map((row) => ({ ...row, deletable: !usedAircraft.has(row.id), crashChecks: crashes.get(row.id) ?? 0 }));
        const gear = byName(gearRows).map((row) => ({ ...row, deletable: !usedGear.has(row.id) }));
        const active = <T extends { retired: boolean }>(items: T[]) => items.filter((item) => !item.retired);
        return {
          aircraft: groupBy(active(aircraft), AIRCRAFT_KINDS, (a) => a.kind).map(([kind, items]) => ({ kind, items })),
          gear: groupBy(active(gear), GEAR_CATEGORIES, (g) => g.category).map(([category, items]) => ({ category, items })),
          retired: { aircraft: aircraft.filter((a) => a.retired), gear: gear.filter((g) => g.retired) },
        };
      });
    },

    async aircraft(id: number): Promise<Aircraft | undefined> {
      const row = await db.aircraft.get(id);
      return row && withUsage(row);
    },
  };
}

/** Thrown when deleting an item that has history; the screen offers Retire instead. */
export class InUseError extends Error {
  constructor(what: 'aircraft' | 'gear') {
    super(`This ${what} has history, so it can only be retired`);
    this.name = 'InUseError';
  }
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });
const byName = <T extends { name: string }>(rows: T[]) => [...rows].sort((a, b) => collator.compare(a.name, b.name));

/** Splits items into groups in `order`, keeping each group's item order and dropping empty groups. */
function groupBy<T, K>(items: T[], order: readonly K[], key: (item: T) => K): [K, T[]][] {
  return order
    .map((k): [K, T[]] => [k, items.filter((item) => key(item) === k)])
    .filter(([, group]) => group.length > 0);
}

/** `update` returns how many rows it changed: 0 means there was no such item (an unchanged value still counts as 1). */
function found(updated: number, what: 'aircraft' | 'gear'): void {
  if (updated === 0) throw new Error(`That ${what} was not found`);
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('A name is needed');
  return trimmed;
}

/** Trims the text fields of an edit; a name, if given, must not be empty. */
function cleanPatch<T extends { name?: string; note?: string }>(patch: T): T {
  const clean = { ...patch };
  if (clean.name !== undefined) clean.name = requireName(clean.name);
  if (clean.note !== undefined) clean.note = clean.note.trim();
  return clean;
}

async function aircraftUnused(db: LogbookDb, id: number): Promise<boolean> {
  const flights = await db.flights.where('aircraftId').equals(id).count();
  const entries = await db.maintenance.where('aircraftId').equals(id).count();
  return flights + entries === 0;
}

async function gearUnused(db: LogbookDb, id: number): Promise<boolean> {
  return (await db.maintenance.where('gearId').equals(id).count()) === 0;
}
