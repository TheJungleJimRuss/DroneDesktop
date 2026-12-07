import { useRef, useState } from 'preact/hooks';
import { CHECKLIST_MODES, type ChecklistMode, type ChecklistView } from '../../logbook';
import { useLogbook } from '../logbook-context';
import { BackToMore } from '../screens/BackLink';
import { Screen } from '../screens/Screen';
import { useHoldSync } from '../sync/holds';
import { useQuery } from '../use-query';
import styles from './Checklists.module.css';

const MODE_LABELS: Record<ChecklistMode, string> = { recreational: 'Recreational', part107: 'Part 107' };

/** More › Checklists: each flight mode's preflight list. Edits apply from the next session. */
export function Checklists() {
  const lists = useQuery(async (logbook) => Promise.all(CHECKLIST_MODES.map((mode) => logbook.checklist(mode))));
  return (
    <Screen title="Checklists" kicker="Your preflight lists. Edits apply from the next session.">
      <BackToMore />
      {lists?.map((list) => <ModeList key={list.mode} list={list} />)}
    </Screen>
  );
}

function ModeList({ list }: { list: ChecklistView }) {
  const logbook = useLogbook();
  const { mode } = list;
  const label = MODE_LABELS[mode];
  const [problem, setProblem] = useState('');
  const [text, setText] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  /** While a handle is dragged: the item and the position it would drop at. */
  const [drag, setDrag] = useState<{ id: number; to: number } | undefined>();
  const listRef = useRef<HTMLOListElement>(null);
  /** Items whose box holds wording not saved yet (they save on leaving the box). */
  const [reworded, setReworded] = useState<number[]>([]);
  const markReworded = (id: number, unsaved: boolean) => setReworded((ids) => [...ids.filter((i) => i !== id), ...(unsaved ? [id] : [])]);
  useHoldSync(text !== '' || list.items.some((item) => reworded.includes(item.id)));
  const run = (action: Promise<unknown>) => {
    setProblem('');
    action.catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };

  const items = [...list.items];
  if (drag) {
    const from = items.findIndex((i) => i.id === drag.id);
    if (from >= 0) items.splice(drag.to, 0, ...items.splice(from, 1));
  }

  /** The position under the finger, from the vertical centres of the rows. */
  const positionAt = (clientY: number): number => {
    const rows = [...(listRef.current?.children ?? [])];
    let index = 0;
    rows.forEach((row, i) => {
      const box = row.getBoundingClientRect();
      if (clientY > box.top + box.height / 2) index = i;
    });
    return index;
  };

  const add = (event: Event) => {
    event.preventDefault();
    if (!text.trim()) return;
    run(logbook.addChecklistItem(mode, text).then(() => setText('')));
  };

  return (
    <section class={styles.mode} aria-label={`${label} checklist`}>
      <h2 class={styles.heading}>{label}</h2>
      <ol class={styles.items} ref={listRef}>
        {items.map((item, index) => (
          <li key={item.id} class={styles.item} data-dragging={drag?.id === item.id}>
            <input
              class={styles.text}
              aria-label={`Item ${index + 1}`}
              defaultValue={item.text}
              key={item.text}
              maxLength={120}
              autocomplete="off"
              onInput={(e) => markReworded(item.id, e.currentTarget.value !== item.text)}
              onBlur={(e) => {
                const value = e.currentTarget.value;
                if (value.trim() === item.text) return markReworded(item.id, false);
                if (!value.trim()) {
                  e.currentTarget.value = item.text;
                  markReworded(item.id, false);
                } else run(logbook.renameChecklistItem(mode, item.id, value).then(() => markReworded(item.id, false)));
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <div class={styles.controls}>
              <button
                type="button"
                class={styles.handle}
                aria-label={`Drag ${item.text} to reorder`}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDrag({ id: item.id, to: index });
                }}
                onPointerMove={(e) => drag && setDrag({ id: drag.id, to: positionAt(e.clientY) })}
                onPointerUp={() => {
                  if (drag) run(logbook.moveChecklistItem(mode, drag.id, drag.to));
                  setDrag(undefined);
                }}
                onPointerCancel={() => setDrag(undefined)}
              >
                ≡
              </button>
              <button
                type="button"
                class={styles.control}
                aria-label={`Move ${item.text} up`}
                disabled={index === 0}
                onClick={() => run(logbook.moveChecklistItem(mode, item.id, index - 1))}
              >
                ↑
              </button>
              <button
                type="button"
                class={styles.control}
                aria-label={`Move ${item.text} down`}
                disabled={index === items.length - 1}
                onClick={() => run(logbook.moveChecklistItem(mode, item.id, index + 1))}
              >
                ↓
              </button>
              <button type="button" class={styles.control} aria-label={`Delete ${item.text}`} onClick={() => run(logbook.removeChecklistItem(mode, item.id))}>
                ×
              </button>
            </div>
          </li>
        ))}
      </ol>
      {items.length === 0 && <p class={styles.empty}>No items. The checklist opens empty and Start goes straight through.</p>}
      <form class={styles.add} onSubmit={add}>
        <input
          class={styles.text}
          aria-label={`New ${label} item`}
          placeholder="New item"
          value={text}
          maxLength={120}
          autocomplete="off"
          onInput={(e) => setText(e.currentTarget.value)}
        />
        <button type="submit" class={styles.addButton}>
          Add
        </button>
      </form>
      {!list.isDefault && (
        <button
          type="button"
          class={styles.reset}
          onClick={() => {
            if (!confirmReset) return setConfirmReset(true);
            setConfirmReset(false);
            run(logbook.resetChecklist(mode));
          }}
          onBlur={() => setConfirmReset(false)}
        >
          {confirmReset ? `Tap again to reset ${label}` : 'Reset to default'}
        </button>
      )}
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </section>
  );
}
