import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Screen } from '../screens/Screen';
import { useUnsavedInput } from '../sync/holds';
import styles from './ItemForm.module.css';

export interface ItemValues<C extends string> {
  name: string;
  choice: C;
  note: string;
  /** A RID module's serial; only filled when the choice is `serialFor`. */
  serial?: string;
}

/** Retire, un-retire and delete, shown when editing an existing aircraft or gear item. */
export interface ItemManage {
  retired: boolean;
  deletable: boolean;
  onRetire(retired: boolean): Promise<void>;
  onDelete(): Promise<void>;
}

interface ItemFormProps<C extends string> {
  title: string;
  kicker: string;
  /** "Kind" for aircraft, "Category" for gear. */
  choiceLabel: string;
  choices: { value: C; label: string }[];
  initial?: ItemValues<C>;
  /** The choice that also asks for a serial number (the RID module category). */
  serialFor?: C;
  saveLabel: string;
  onSave(values: ItemValues<C>): Promise<void>;
  onCancel(): void;
  manage?: ItemManage;
  /** Shown between the heading and the form, e.g. an aircraft's totals. */
  above?: ComponentChildren;
  /** Extra sections shown below the form, e.g. an aircraft's packs that fit. */
  children?: ComponentChildren;
}

/** The add and edit form shared by aircraft and gear: a name, one tap for kind or category, a note. */
export function ItemForm<C extends string>(props: ItemFormProps<C>) {
  const { initial, manage } = props;
  const [name, setName] = useState(initial?.name ?? '');
  const [choice, setChoice] = useState<C | undefined>(initial?.choice);
  const [note, setNote] = useState(initial?.note ?? '');
  const [serial, setSerial] = useState(initial?.serial ?? '');
  const [problem, setProblem] = useState('');
  useUnsavedInput([name, choice, note, serial]); // saving and Cancel both leave the page
  const attempt = (action: () => Promise<void>) => {
    setProblem('');
    action().catch((error: unknown) => setProblem(error instanceof Error ? error.message : String(error)));
  };

  const submit = (event: Event) => {
    event.preventDefault();
    if (!choice || !name.trim()) return; // the browser's required checks have already said why
    attempt(() => props.onSave({ name, choice, note, ...(props.serialFor === choice && { serial }) }));
  };

  return (
    <Screen title={props.title} kicker={props.kicker}>
      {props.above}
      <form class={styles.form} onSubmit={submit}>
        <label class={styles.field}>
          <span class={styles.label}>Name</span>
          <input
            class={styles.input}
            value={name}
            required
            autocomplete="off"
            onInput={(e) => setName(e.currentTarget.value)}
          />
        </label>
        <fieldset class={styles.field}>
          <legend class={styles.label}>{props.choiceLabel}</legend>
          <div class={styles.choices}>
            {props.choices.map((option) => (
              <label key={option.value} class={styles.choice}>
                <input
                  type="radio"
                  name="choice"
                  value={option.value}
                  required
                  checked={choice === option.value}
                  onChange={() => setChoice(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {props.serialFor !== undefined && choice === props.serialFor && (
          <label class={styles.field}>
            <span class={styles.label}>
              Serial number <span class={styles.optional}>(optional)</span>
            </span>
            <input class={styles.input} value={serial} autocomplete="off" onInput={(e) => setSerial(e.currentTarget.value)} />
          </label>
        )}
        <label class={styles.field}>
          <span class={styles.label}>
            Note <span class={styles.optional}>(optional)</span>
          </span>
          <textarea class={styles.input} rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} />
        </label>
        <div class={styles.actions}>
          <button type="submit" class={styles.primary}>
            {props.saveLabel}
          </button>
          <button type="button" class={styles.secondary} onClick={props.onCancel}>
            Cancel
          </button>
        </div>
      </form>
      {props.children}
      {manage && <ManageItem name={initial?.name ?? ''} manage={manage} attempt={attempt} />}
      <p class={styles.problem} role="alert">
        {problem}
      </p>
    </Screen>
  );
}

interface ManageItemProps {
  name: string;
  manage: ItemManage;
  /** Runs an action and shows its error, e.g. Delete refused because a flight was just logged in another tab. */
  attempt(action: () => Promise<void>): void;
}

function ManageItem({ name, manage, attempt }: ManageItemProps) {
  const [confirming, setConfirming] = useState(false);
  return (
    <section class={styles.manage} aria-label="Retire or delete">
      <button type="button" class={styles.secondary} onClick={() => attempt(() => manage.onRetire(!manage.retired))}>
        {manage.retired ? 'Un-retire' : 'Retire'}
      </button>
      {manage.deletable && !confirming && (
        <button type="button" class={styles.warn} onClick={() => setConfirming(true)}>
          Delete
        </button>
      )}
      {!manage.deletable && <p class={styles.hint}>It has flights or maintenance entries, so it can only be retired.</p>}
      {confirming && (
        <div class={styles.confirm} role="group" aria-label="Confirm delete">
          <p>Delete {name}? This can't be undone.</p>
          <div class={styles.actions}>
            <button type="button" class={styles.warn} onClick={() => attempt(manage.onDelete)}>
              Delete {name}
            </button>
            <button type="button" class={styles.secondary} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
