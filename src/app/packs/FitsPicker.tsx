import { AIRCRAFT_KINDS, type Aircraft } from '../../logbook';
import { KIND_GROUP_LABELS } from '../aircraft-gear/labels';
import styles from './Packs.module.css';

/** Ticks for the aircraft a pack fits, grouped FPV then Camera. Used by Add packs and the pack page. */
export function FitsPicker({
  aircraft,
  value,
  onChange,
}: {
  aircraft: Aircraft[];
  value: number[];
  onChange(next: number[]): void;
}) {
  const active = aircraft.filter((a) => !a.retired);
  if (active.length === 0) return <p class={styles.hint}>Add an aircraft first, then tick which ones this pack fits.</p>;
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <>
      {AIRCRAFT_KINDS.map((kind) => {
        const group = active.filter((a) => a.kind === kind);
        if (group.length === 0) return null;
        return (
          <fieldset key={kind} class={styles.fieldset}>
            <legend class={styles.label}>{KIND_GROUP_LABELS[kind]}</legend>
            <div class={styles.ticks}>
              {group.map((item) => (
                <label key={item.id} class={styles.tick}>
                  <input type="checkbox" checked={value.includes(item.id)} onChange={() => toggle(item.id)} />
                  <span>{item.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </>
  );
}
