import type { ChecklistItem, ChecklistMode, ChecklistRow, LogbookDb, PreflightSnapshot } from './db';
import type { Clock } from './index';

export type { ChecklistItem, ChecklistMode } from './db';
export { CHECKLIST_MODES } from './db';

/** Default checklists, worded as in wayfinder ticket 10. */
export const DEFAULT_CHECKLISTS: Record<ChecklistMode, readonly string[]> = {
  recreational: [
    'TRUST cert + registration on me',
    'Airspace checked (B4UFLY / LAANC)',
    'Wind and weather OK',
    'Area clear of people',
    'Props tight, frame intact',
    'Radio, goggles, packs charged',
    'Failsafe set / RTH home point',
    'Remote ID on',
  ],
  part107: [
    'Remote pilot cert, ID, registration on me',
    'Aircraft registration marked',
    'Airspace + LAANC / waiver in hand',
    'NOTAMs and TFRs checked',
    'Weather meets 107.51 (3 SM, cloud clearance)',
    'Area clear, no flight over people',
    'Crew / visual observer briefed',
    'Aircraft condition checked (107.15)',
    'Props tight, frame intact',
    'Radio, packs charged',
    'Failsafe set / RTH home point',
    'Remote ID broadcasting',
  ],
};

export type PreflightStatus = 'done' | 'partial' | 'skipped';

export interface ChecklistView {
  mode: ChecklistMode;
  items: ChecklistItem[];
  /** True while the list is the built-in one (never edited, or reset). */
  isDefault: boolean;
}

export interface PreflightProgress {
  ticked: number;
  total: number;
  /** Whether the session's first Start has been let through, so later Starts are one tap. */
  passed: boolean;
}

export interface PreflightView extends PreflightProgress {
  sessionId: number;
  mode: ChecklistMode;
  items: PreflightSnapshot['items'];
  status: PreflightStatus;
  /** True once the session has ended: the snapshot can't change any more. */
  locked: boolean;
}

export function preflightProgress(snapshot: PreflightSnapshot): PreflightProgress {
  return {
    ticked: snapshot.items.filter((i) => i.tickedAt !== undefined).length,
    total: snapshot.items.length,
    passed: snapshot.passedAt !== undefined,
  };
}

/** done = every item ticked; partial = some; skipped = none, or the checklist was never opened. */
export function statusOf(snapshot: PreflightSnapshot | undefined): PreflightStatus {
  if (!snapshot) return 'skipped';
  const { ticked, total } = preflightProgress(snapshot);
  if (ticked === total && total > 0) return 'done';
  return ticked > 0 ? 'partial' : 'skipped';
}

const defaultRow = (mode: ChecklistMode): ChecklistRow => ({
  mode,
  items: DEFAULT_CHECKLISTS[mode].map((text, i) => ({ id: i + 1, text })),
  nextId: DEFAULT_CHECKLISTS[mode].length + 1,
});

export function checklistCommands(db: LogbookDb, clock: Clock) {
  const nowIso = () => clock.now().toISOString();
  const row = async (mode: ChecklistMode) => (await db.checklists.get(mode)) ?? defaultRow(mode);
  const cleanText = (text: string) => {
    const t = text.trim();
    if (!t) throw new Error('An item needs some words');
    return t;
  };

  /** Applies an edit to a mode's row and saves it; Reset removes the row. */
  async function edit(mode: ChecklistMode, change: (row: ChecklistRow) => void): Promise<void> {
    await db.transaction('rw', db.checklists, async () => {
      const current = structuredClone(await row(mode));
      change(current);
      await db.checklists.put(current);
    });
  }
  const findItem = (r: ChecklistRow, id: number) => {
    const index = r.items.findIndex((i) => i.id === id);
    if (index < 0) throw new Error('That item was not found');
    return index;
  };

  async function sessionRow(sessionId: number) {
    const session = await db.sessions.get(sessionId);
    if (!session) throw new Error('That session was not found');
    return session;
  }
  const view = (sessionId: number, ended: boolean, snapshot: PreflightSnapshot): PreflightView => ({
    sessionId,
    mode: snapshot.mode,
    items: snapshot.items,
    ...preflightProgress(snapshot),
    status: statusOf(snapshot),
    locked: ended,
  });
  const newSnapshot = async (mode: ChecklistMode): Promise<PreflightSnapshot> => ({
    mode,
    items: (await row(mode)).items.map((i) => ({ ...i })),
    openedAt: nowIso(),
  });

  return {
    /** A mode's checklist: the pilot's edited list, or the default. */
    async checklist(mode: ChecklistMode): Promise<ChecklistView> {
      const stored = await db.checklists.get(mode);
      const r = stored ?? defaultRow(mode);
      return { mode, items: r.items, isDefault: stored === undefined };
    },

    async addChecklistItem(mode: ChecklistMode, text: string): Promise<void> {
      const clean = cleanText(text);
      await edit(mode, (r) => {
        r.items.push({ id: r.nextId++, text: clean });
      });
    },

    async renameChecklistItem(mode: ChecklistMode, id: number, text: string): Promise<void> {
      const clean = cleanText(text);
      await edit(mode, (r) => {
        r.items[findItem(r, id)].text = clean;
      });
    },

    /** Moves an item to a 0-based position in the list. */
    async moveChecklistItem(mode: ChecklistMode, id: number, toIndex: number): Promise<void> {
      await edit(mode, (r) => {
        const [item] = r.items.splice(findItem(r, id), 1);
        r.items.splice(Math.max(0, Math.min(r.items.length, toIndex)), 0, item);
      });
    },

    async removeChecklistItem(mode: ChecklistMode, id: number): Promise<void> {
      await edit(mode, (r) => {
        r.items.splice(findItem(r, id), 1);
      });
    },

    /** Back to the built-in list. Past preflight checks keep their snapshots. */
    async resetChecklist(mode: ChecklistMode): Promise<void> {
      await db.checklists.delete(mode);
    },

    /**
     * The session's preflight check, created from the mode's checklist as it is now if this is the first look.
     * Later edits to the checklist never change it.
     */
    async openPreflight(sessionId: number): Promise<PreflightView> {
      return db.transaction('rw', db.sessions, db.checklists, async () => {
        const session = await sessionRow(sessionId);
        if (session.preflight) return view(sessionId, session.endedAt !== undefined, session.preflight);
        if (session.endedAt !== undefined) throw new Error('That session has ended');
        const snapshot = await newSnapshot(session.mode as ChecklistMode);
        await db.sessions.update(sessionId, { preflight: snapshot });
        return view(sessionId, false, snapshot);
      });
    },

    /** The preflight check as saved; undefined if the checklist was never opened for this session. */
    async preflight(sessionId: number): Promise<PreflightView | undefined> {
      const session = await db.sessions.get(sessionId);
      return session?.preflight && view(sessionId, session.endedAt !== undefined, session.preflight);
    },

    /** Ticks or unticks one item (stamping or clearing its time). Refused once the session has ended. */
    async tickPreflightItem(sessionId: number, itemId: number, ticked: boolean): Promise<void> {
      await db.transaction('rw', db.sessions, async () => {
        const session = await sessionRow(sessionId);
        if (session.endedAt !== undefined) throw new Error('The session has ended; its checklist is locked');
        const snapshot = session.preflight;
        const item = snapshot?.items.find((i) => i.id === itemId);
        if (!snapshot || !item) throw new Error('That item was not found');
        if (ticked) item.tickedAt = item.tickedAt ?? nowIso();
        else delete item.tickedAt;
        await db.sessions.update(sessionId, { preflight: snapshot });
      });
    },

    /** Lets the session's first Start through (Done · Start or Start anyway); opens the check if it never was. */
    async passPreflight(sessionId: number): Promise<void> {
      await db.transaction('rw', db.sessions, db.checklists, async () => {
        const session = await sessionRow(sessionId);
        if (session.endedAt !== undefined) throw new Error('That session has ended');
        const snapshot = session.preflight ?? (await newSnapshot(session.mode as ChecklistMode));
        if (snapshot.passedAt === undefined) snapshot.passedAt = nowIso();
        await db.sessions.update(sessionId, { preflight: snapshot });
      });
    },

    /** done / partial / skipped; a checklist that was never opened counts as skipped. */
    async preflightStatus(sessionId: number): Promise<PreflightStatus> {
      return statusOf((await db.sessions.get(sessionId))?.preflight);
    },
  };
}
