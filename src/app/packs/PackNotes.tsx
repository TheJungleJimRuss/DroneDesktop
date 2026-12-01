import { useState } from 'preact/hooks';
import { localDate, PACK_NOTE_KINDS, type PackNote, type PackNoteKind } from '../../logbook';
import { Sheet } from '../field/Sheet';
import { useLogbook } from '../logbook-context';
import { useQuery } from '../use-query';
import { shortDate } from '../today/labels';
import { NOTE_LABELS } from './labels';
import styles from './Packs.module.css';

/** A pack's timeline of notes, newest first, with Add note, and Edit / Delete on each note. */
export function PackNotes({ number }: { number: number }) {
  const notes = useQuery((l) => l.packNotes(number), [number]);
  const [editing, setEditing] = useState<PackNote | 'new' | undefined>();
  return (
    <section class={styles.group} aria-labelledby="pack-notes">
      <h2 id="pack-notes" class={styles.heading}>
        Notes
      </h2>
      {notes?.length === 0 && <p class={styles.hint}>No notes yet. Add one when it puffs, gets damaged or checks out fine.</p>}
      {notes && notes.length > 0 && (
        <ol class={styles.timeline}>
          {notes.map((note) => (
            <li key={note.id} class={styles.note}>
              <div class={styles.noteText}>
                <span class={`${styles.noteKind} ${note.kind === 'puffed' || note.kind === 'damaged' ? styles.noteFlag : ''}`}>{NOTE_LABELS[note.kind]}</span>
                <span class={styles.facts}>{shortDate(localDate(new Date(note.at)))}</span>
                {note.text && <span class={styles.noteBody}>{note.text}</span>}
              </div>
              <button type="button" class={styles.secondary} aria-label={`Edit ${NOTE_LABELS[note.kind]} note from ${shortDate(localDate(new Date(note.at)))}`} onClick={() => setEditing(note)}>
                Edit
              </button>
            </li>
          ))}
        </ol>
      )}
      <div class={styles.actions}>
        <button type="button" class={styles.secondary} onClick={() => setEditing('new')}>
          Add note
        </button>
      </div>
      {editing && <NoteSheet number={number} note={editing === 'new' ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </section>
  );
}

function NoteSheet({ number, note, onClose }: { number: number; note?: PackNote; onClose(): void }) {
  const logbook = useLogbook();
  const [kind, setKind] = useState<PackNoteKind>(note?.kind ?? 'puffed');
  const [text, setText] = useState(note?.text ?? '');
  const [problem, setProblem] = useState('');
  const run = (action: Promise<unknown>) => action.then(onClose, (error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  const submit = (event: Event) => {
    event.preventDefault();
    setProblem('');
    void run(note ? logbook.editPackNote(note.id, { kind, text }) : logbook.addPackNote(number, { kind, text }));
  };
  return (
    <Sheet title={note ? 'Edit note' : 'Add note'} onClose={onClose}>
      <form class={styles.form} onSubmit={submit}>
        <fieldset class={styles.fieldset}>
          <legend class={styles.label}>What happened</legend>
          <div class={styles.ticks}>
            {PACK_NOTE_KINDS.map((k) => (
              <label key={k} class={styles.tick}>
                <input type="radio" name="note-kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
                <span>{NOTE_LABELS[k]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label class={styles.field}>
          <span class={styles.label}>
            Note {kind !== 'other' && <span class={styles.optional}>(optional)</span>}
          </span>
          <input class={styles.input} value={text} maxLength={200} autocomplete="off" onInput={(e) => setText(e.currentTarget.value)} />
        </label>
        <div class={styles.actions}>
          <button type="submit" class={styles.primary}>
            Save
          </button>
          <button type="button" class={styles.secondary} onClick={onClose}>
            Cancel
          </button>
          {note && (
            <button type="button" class={styles.warn} onClick={() => void run(logbook.deletePackNote(note.id))}>
              Delete note
            </button>
          )}
        </div>
        <p class={styles.problem} role="alert">
          {problem}
        </p>
      </form>
    </Sheet>
  );
}
