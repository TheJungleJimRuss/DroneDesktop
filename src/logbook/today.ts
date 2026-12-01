import type { AircraftKind, LogbookDb, SessionRow } from './db';
import { crashCheckCounts, daysBetween, localDate, reportByDate } from './crashes';
import type { Clock } from './index';
import { flightsSinceInspection, INSPECTION_EVERY } from './maintenance';
import { healthOf, packFlags, type PackFlag, type PackReminderReason, type RetireReason } from './pack-health';

/** The slots of the needs-attention list, in the order they appear. Later tickets fill the empty ones. */
export const ATTENTION_SLOTS = [
  'accident',
  'aircraft-crash-check',
  'pack-crash-check',
  'retire-hint',
  'inspection-due',
  'expiry',
  'pack-reminder',
] as const;
export type AttentionSlot = (typeof ATTENTION_SLOTS)[number];

/** A reportable accident not yet reported. `overdue` once today is past `reportBy`. */
export interface AccidentItem {
  kind: 'accident';
  key: string;
  flightId: number;
  aircraft: string;
  pack: number;
  /** Local dates, YYYY-MM-DD. */
  crashedOn: string;
  reportBy: string;
  /** Days left to report; negative once overdue. */
  daysLeft: number;
  overdue: boolean;
}

export interface AircraftCrashCheckItem {
  kind: 'aircraft-crash-check';
  key: string;
  aircraftId: number;
  name: string;
  crashes: number;
}

export interface PackCrashCheckItem {
  kind: 'pack-crash-check';
  key: string;
  number: number;
  crashes: number;
}

/** A pack that is flagged or has reached its cycle count: "Retire?". One line per pack. */
export interface RetireHintItem {
  kind: 'retire-hint';
  key: string;
  number: number;
  reason: RetireReason;
  /** The flag behind a 'flagged' hint. */
  flag?: PackFlag;
  cycles: number;
}

/** Packs left Charged 3+ days or Used 7+ days: one line per reason, opening Packs filtered to `numbers`. */
export interface PackReminderItem {
  kind: 'pack-reminder';
  key: string;
  reason: PackReminderReason;
  numbers: number[];
  count: number;
}

/** An aircraft with 25+ flights since its last Inspection entry (or since it was added). */
export interface InspectionDueItem {
  kind: 'inspection-due';
  key: string;
  aircraftId: number;
  name: string;
  /** Flights since the last inspection. */
  flights: number;
}

/** One line of needs attention. Ticket 17 adds its kind to this union when it fills the expiry slot. */
export type AttentionItem = AccidentItem | AircraftCrashCheckItem | PackCrashCheckItem | RetireHintItem | InspectionDueItem | PackReminderItem;

/** A pack on Today. */
export interface TodayPack {
  number: number;
  cells?: number;
  capacity?: number;
  cycles: number;
  /** Uncleared crashes (a crash check when above 0). */
  crashChecks: number;
}

export interface TodayView {
  /** Charged packs by what they fit; a pack fitting both kinds is in both, one fitting nothing is in `none`. */
  charged: { fpv: TodayPack[]; camera: TodayPack[]; none: TodayPack[] };
  used: TodayPack[];
  /** The running session, for the card that leads back to Fly. */
  running?: { sessionId: number; spotName: string; mode: SessionRow['mode']; startedAt: string; flights: number; flying: boolean };
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

export function todayCommands(db: LogbookDb, clock: Clock) {
  type Builder = () => Promise<AttentionItem[]>;

  const accidents: Builder = async () => {
    const today = localDate(clock.now());
    const flights = await db.flights.filter((f) => f.crash && f.accident === true && f.reportedOn === undefined && f.endedAt !== undefined).toArray();
    const aircraft = new Map((await db.aircraft.toArray()).map((a) => [a.id, a.name]));
    return flights
      .map((f): AccidentItem => {
        const reportBy = reportByDate(f.endedAt!);
        const daysLeft = daysBetween(today, reportBy);
        return {
          kind: 'accident',
          key: `accident-${f.id}`,
          flightId: f.id,
          aircraft: aircraft.get(f.aircraftId) ?? 'Unknown aircraft',
          pack: f.packId,
          crashedOn: localDate(new Date(f.endedAt!)),
          reportBy,
          daysLeft,
          overdue: daysLeft < 0,
        };
      })
      .sort((a, b) => a.reportBy.localeCompare(b.reportBy) || a.flightId - b.flightId);
  };

  const aircraftChecks: Builder = async () => {
    const counts = (await crashCheckCounts(db)).aircraft;
    return (await db.aircraft.toArray())
      .filter((a) => !a.retired && counts.has(a.id))
      .sort((a, b) => collator.compare(a.name, b.name))
      .map((a): AircraftCrashCheckItem => ({ kind: 'aircraft-crash-check', key: `aircraft-${a.id}`, aircraftId: a.id, name: a.name, crashes: counts.get(a.id)! }));
  };

  const packChecks: Builder = async () => {
    const counts = (await crashCheckCounts(db)).packs;
    return (await db.packs.toArray())
      .filter((p) => p.chargeState !== 'retired' && counts.has(p.number))
      .sort((a, b) => a.number - b.number)
      .map((p): PackCrashCheckItem => ({ kind: 'pack-crash-check', key: `pack-${p.number}`, number: p.number, crashes: counts.get(p.number)! }));
  };

  const inspections: Builder = async () => {
    const counts = await flightsSinceInspection(db);
    return (await db.aircraft.toArray())
      .filter((a) => !a.retired && (counts.get(a.id) ?? 0) >= INSPECTION_EVERY)
      .sort((a, b) => collator.compare(a.name, b.name))
      .map((a): InspectionDueItem => ({ kind: 'inspection-due', key: `inspection-${a.id}`, aircraftId: a.id, name: a.name, flights: counts.get(a.id)! }));
  };

  const empty: Builder = async () => [];

  /** Every active pack with its health, by number. */
  const packHealth = async () => {
    const [packs, flags] = await Promise.all([db.packs.toArray(), packFlags(db)]);
    const now = clock.now();
    return packs
      .filter((p) => p.chargeState !== 'retired')
      .sort((a, b) => a.number - b.number)
      .map((pack) => ({ pack, health: healthOf(pack, flags.get(pack.number), now) }));
  };

  const retireHints: Builder = async () =>
    (await packHealth())
      .filter(({ health }) => health.hint !== undefined)
      .map(({ pack, health }): RetireHintItem => ({
        kind: 'retire-hint',
        key: `retire-${pack.number}`,
        number: pack.number,
        reason: health.hint!,
        ...(health.flag && { flag: health.flag }),
        cycles: pack.cycles,
      }));

  const packReminders: Builder = async () => {
    const all = await packHealth();
    return (['charged', 'used'] as const).flatMap((reason): PackReminderItem[] => {
      const numbers = all.filter(({ health }) => health.reminder === reason).map(({ pack }) => pack.number);
      return numbers.length ? [{ kind: 'pack-reminder', key: `reminder-${reason}`, reason, numbers, count: numbers.length }] : [];
    });
  };

  /** One builder per slot; a later ticket replaces its `empty`. Retired aircraft, gear and packs never show. */
  const builders: Record<AttentionSlot, Builder> = {
    accident: accidents,
    'aircraft-crash-check': aircraftChecks,
    'pack-crash-check': packChecks,
    'retire-hint': retireHints,
    'inspection-due': inspections,
    expiry: empty, // ticket 17
    'pack-reminder': packReminders,
  };

  return {
    /** Everything that needs attention, as one list in the slots' order (accidents first). */
    async needsAttention(): Promise<AttentionItem[]> {
      return db.transaction('r', [db.flights, db.aircraft, db.packs, db.packNotes, db.sessions, db.maintenance], async () => {
        const lists = await Promise.all(ATTENTION_SLOTS.map((slot) => builders[slot]()));
        return lists.flat();
      });
    },

    /** Today's packs and session: charged packs split FPV / camera by fits, Used packs, the running session. */
    async todayView(): Promise<TodayView> {
      return db.transaction('r', [db.packs, db.aircraft, db.flights, db.sessions, db.spots, db.maintenance], async () => {
        const [packs, aircraft, counts] = await Promise.all([db.packs.toArray(), db.aircraft.toArray(), crashCheckCounts(db)]);
        const kindOf = new Map<number, AircraftKind>(aircraft.filter((a) => !a.retired).map((a) => [a.id, a.kind]));
        const shown = (p: (typeof packs)[number]): TodayPack => ({
          number: p.number,
          ...(p.cells !== undefined && { cells: p.cells }),
          ...(p.capacity !== undefined && { capacity: p.capacity }),
          cycles: p.cycles,
          crashChecks: counts.packs.get(p.number) ?? 0,
        });
        const byNumber = (a: TodayPack, b: TodayPack) => a.number - b.number;
        const inState = (state: string) => packs.filter((p) => p.chargeState === state);
        const charged = { fpv: [] as TodayPack[], camera: [] as TodayPack[], none: [] as TodayPack[] };
        for (const pack of inState('charged')) {
          const kinds = new Set(pack.fits.map((id) => kindOf.get(id)));
          if (kinds.has('fpv')) charged.fpv.push(shown(pack));
          if (kinds.has('camera')) charged.camera.push(shown(pack));
          if (!kinds.has('fpv') && !kinds.has('camera')) charged.none.push(shown(pack));
        }
        charged.fpv.sort(byNumber);
        charged.camera.sort(byNumber);
        charged.none.sort(byNumber);

        const last = await db.sessions.orderBy('id').last();
        let running: TodayView['running'];
        if (last && last.endedAt === undefined) {
          const [spot, flights] = await Promise.all([db.spots.get(last.spotId), db.flights.where('sessionId').equals(last.id).toArray()]);
          running = {
            sessionId: last.id,
            spotName: spot?.name ?? 'Unknown spot',
            mode: last.mode,
            startedAt: last.startedAt,
            flights: flights.length,
            flying: flights.some((f) => f.endedAt === undefined && !f.stopMissed),
          };
        }
        return { charged, used: inState('used').map(shown).sort(byNumber), ...(running && { running }) };
      });
    },
  };
}
