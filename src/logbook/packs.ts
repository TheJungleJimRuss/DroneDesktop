import { CHARGE_STATES, type ChargeState, type LogbookDb, type PackRow } from './db';
import { crashCheckCounts } from './crashes';
import { CYCLE_HINT_AT, enterState, healthOf, nextHintStep, packFlags, type PackFlag, type PackHealth } from './pack-health';
import type { Clock } from './index';

export { CHARGE_STATES };
export type { PackFlag };
export type { ChargeState };

/** A pack as screens see it. */
export interface Pack extends PackRow {
  /** Whole days since the pack was added. */
  ageDays: number;
  /** Where a tap on the charge state moves the pack; undefined for a Retired pack. */
  nextState?: ChargeState;
  /** False once the pack has flights. */
  deletable: boolean;
  /** Crashes since the pack was last looked at; above 0 is a crash check. */
  crashChecks: number;
  /** Puffed or Damaged until an OK again note; Start warns on it and the suggestion skips it. */
  flag?: PackFlag;
  /** A Retire? hint: for a flag, or for 150+ cycles ("Keep flying" hides the cycle one). */
  hint?: PackHealth['hint'];
  /** Charged 3+ days or Used 7+ days. */
  reminder?: PackHealth['reminder'];
}

/** The Packs tab: active packs by state, each ordered by number; Retired apart. */
export interface PackList {
  charged: Pack[];
  used: Pack[];
  storage: Pack[];
  retired: Pack[];
}

/** One non-retired pack in an aircraft's "Packs that fit" list; `fit` says whether it fits that aircraft. */
export type FitPack = Pack & { fit: boolean };

export interface NewPacks {
  /** How many packs to add; they take consecutive numbers. */
  count: number;
  cells?: number;
  capacity?: number;
  fits?: number[];
}

export interface PackPatch {
  /** 1–6, or null to clear. */
  cells?: number | null;
  /** mAh, or null to clear. */
  capacity?: number | null;
  /** A correction of the cycle count, 0 or more; recharges count on from it. */
  cycles?: number;
}

export const MAX_CELLS = 6;
const MAX_BATCH = 99;
const PACK_NUMBER = 'packNumber';
const DAY_MS = 86_400_000;

/** What a tap on the charge state does: Storage and Used charge, Charged is flown. Other moves are picked on the pack page. */
const NEXT: Record<ChargeState, ChargeState | undefined> = {
  storage: 'charged',
  charged: 'used',
  used: 'charged',
  retired: undefined,
};

/** Thrown when deleting a pack that has flights; the screen offers Retire instead. */
export class PackInUseError extends Error {
  constructor() {
    super('This pack has flights, so it can only be retired');
    this.name = 'PackInUseError';
  }
}

export function packCommands(db: LogbookDb, clock: Clock) {
  const view = (
    row: PackRow,
    flown: ReadonlySet<number>,
    crashes: ReadonlyMap<number, number>,
    flags: ReadonlyMap<number, PackFlag>,
  ): Pack => ({
    ...row,
    ...healthOf(row, flags.get(row.number), clock.now()),
    ageDays: Math.max(0, Math.floor((clock.now().getTime() - new Date(row.addedAt).getTime()) / DAY_MS)),
    nextState: NEXT[row.chargeState],
    deletable: !flown.has(row.number),
    crashChecks: crashes.get(row.number) ?? 0,
  });
  const flownPacks = async (): Promise<Set<number>> =>
    new Set((await db.flights.orderBy('packId').uniqueKeys()).filter((key): key is number => typeof key === 'number'));
  const byNumber = (a: { number: number }, b: { number: number }) => a.number - b.number;

  const getPack = async (number: number): Promise<PackRow> => {
    const row = await db.packs.get(number);
    if (!row) throw new Error('That pack was not found');
    return row;
  };

  /** Moves a pack to a charge state; see the public `setPackState`. */
  async function setPackState(number: number, state: ChargeState): Promise<void> {
    await db.transaction('rw', db.packs, async () => {
      const row = await getPack(number);
      if (row.chargeState === state) return;
      if (row.chargeState === 'retired') throw new Error('A retired pack stays retired');
      const recharged = row.chargeState === 'used' && (state === 'charged' || state === 'storage');
      await db.packs.update(number, {
        ...enterState(row, state, clock.now().toISOString()),
        cycles: row.cycles + (recharged ? 1 : 0),
      });
    });
  }

  async function packList(): Promise<PackList> {
    return db.transaction('r', db.packs, db.flights, db.packNotes, db.maintenance, async () => {
      const [rows, flown, crashes, flags] = await Promise.all([db.packs.toArray(), flownPacks(), crashCheckCounts(db), packFlags(db)]);
      const packs = rows.map((row) => view(row, flown, crashes.packs, flags)).sort(byNumber);
      const inState = (state: ChargeState) => packs.filter((p) => p.chargeState === state);
      return {
        charged: inState('charged'),
        used: inState('used'),
        storage: inState('storage'),
        retired: inState('retired'),
      };
    });
  }

  return {
    /** Adds `count` packs in Storage with 0 cycles and returns their numbers (consecutive, never reused). */
    async addPacks(input: NewPacks): Promise<number[]> {
      if (!Number.isInteger(input.count) || input.count < 1 || input.count > MAX_BATCH) {
        throw new Error(`How many packs? A whole number from 1 to ${MAX_BATCH}`);
      }
      const cells = cleanCells(input.cells);
      const capacity = cleanCapacity(input.capacity);
      const fits = cleanFits(input.fits ?? []);
      const addedAt = clock.now().toISOString();
      return db.transaction('rw', db.packs, db.counters, async () => {
        const last = (await db.counters.get(PACK_NUMBER))?.value ?? 0;
        const rows: PackRow[] = Array.from({ length: input.count }, (_, i) => ({
          number: last + i + 1,
          chargeState: 'storage',
          ...(cells !== undefined && { cells }),
          ...(capacity !== undefined && { capacity }),
          cycles: 0,
          fits: [...fits],
          addedAt,
          stateSince: addedAt,
        }));
        await db.counters.put({ name: PACK_NUMBER, value: last + input.count });
        await db.packs.bulkAdd(rows);
        return rows.map((row) => row.number);
      });
    },

    /** Edits cells, capacity and the cycle count. The number can't be edited, so anything else in the patch is ignored. */
    async editPack(number: number, patch: PackPatch): Promise<void> {
      await db.transaction('rw', db.packs, async () => {
        const row = await getPack(number);
        if (patch.cells !== undefined)
          setOrClear(row, 'cells', patch.cells === null ? undefined : cleanCells(patch.cells));
        if (patch.capacity !== undefined) {
          setOrClear(row, 'capacity', patch.capacity === null ? undefined : cleanCapacity(patch.capacity));
        }
        if (patch.cycles !== undefined) correctCycles(row, cleanCycles(patch.cycles));
        await db.packs.put(row);
      });
    },

    /**
     * Moves a pack to a charge state. Used -> Charged and Used -> Storage add one cycle; every other
     * move adds none; a Retired pack stays Retired. Setting the state it already has does nothing.
     */
    setPackState,

    /** A tap on the charge state: moves the pack on to its `nextState`. */
    async advancePack(number: number): Promise<void> {
      await db.transaction('rw', db.packs, async () => {
        const next = NEXT[(await getPack(number)).chargeState];
        if (!next) throw new Error('A retired pack stays retired');
        await setPackState(number, next);
      });
    },

    async setPackFits(number: number, aircraftIds: number[]): Promise<void> {
      const fits = cleanFits(aircraftIds);
      await db.transaction('rw', db.packs, async () => {
        await getPack(number);
        await db.packs.update(number, { fits });
      });
    },

    /** Sets which packs an aircraft fits, from the aircraft's page. Retired packs are left as they were. */
    async setAircraftFits(aircraftId: number, packNumbers: number[]): Promise<void> {
      const chosen = new Set(packNumbers);
      await db.transaction('rw', db.packs, async () => {
        const rows = await db.packs.toArray();
        for (const row of rows) {
          if (row.chargeState === 'retired') continue;
          const has = row.fits.includes(aircraftId);
          if (has === chosen.has(row.number)) continue;
          const fits = has ? row.fits.filter((id) => id !== aircraftId) : cleanFits([...row.fits, aircraftId]);
          await db.packs.update(row.number, { fits });
        }
      });
    },

    /** Deletes a pack with no flights. The number is never handed out again. */
    async deletePack(number: number): Promise<void> {
      await db.transaction('rw', db.packs, db.flights, db.packNotes, async () => {
        if ((await flownPacks()).has(number)) throw new PackInUseError();
        await db.packs.delete(number);
        await db.packNotes.where('packId').equals(number).delete();
      });
    },

    async pack(number: number): Promise<Pack | undefined> {
      return db.transaction('r', db.packs, db.flights, db.packNotes, db.maintenance, async () => {
        const row = await db.packs.get(number);
        return row && view(row, await flownPacks(), (await crashCheckCounts(db)).packs, await packFlags(db));
      });
    },

    packList,

    /** The aircraft's page list: every non-retired pack by number, with `fit` set when it fits the aircraft. */
    async packsForAircraft(aircraftId: number): Promise<FitPack[]> {
      const list = await packList();
      return [...list.charged, ...list.used, ...list.storage]
        .sort(byNumber)
        .map((pack) => ({ ...pack, fit: pack.fits.includes(aircraftId) }));
    },
  };
}

function setOrClear<K extends 'cells' | 'capacity'>(row: PackRow, key: K, value: number | undefined): void {
  if (value === undefined) delete row[key];
  else row[key] = value;
}

function cleanCycles(cycles: number): number {
  if (!Number.isSafeInteger(cycles) || cycles < 0) throw new Error('Cycles is a whole number, 0 or more');
  return cycles;
}

/** Writes a corrected count. Lowering it also lowers a "Keep flying" threshold that was set for the higher count. */
function correctCycles(row: PackRow, cycles: number): void {
  if (cycles < row.cycles && row.cycleHintAt !== undefined) {
    const usual = nextHintStep(cycles);
    if (usual === CYCLE_HINT_AT) delete row.cycleHintAt;
    else row.cycleHintAt = Math.min(row.cycleHintAt, usual);
  }
  row.cycles = cycles;
}

function cleanCells(cells: number | undefined): number | undefined {
  if (cells === undefined) return undefined;
  if (!Number.isInteger(cells) || cells < 1 || cells > MAX_CELLS) throw new Error(`Cells are 1S to ${MAX_CELLS}S`);
  return cells;
}

function cleanCapacity(capacity: number | undefined): number | undefined {
  if (capacity === undefined) return undefined;
  if (!Number.isInteger(capacity) || capacity < 1) throw new Error('Capacity is a whole number of mAh');
  return capacity;
}

const cleanFits = (ids: number[]): number[] => [...new Set(ids)].sort((a, b) => a - b);
