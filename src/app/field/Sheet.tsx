import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import styles from './Field.module.css';

/** A bottom sheet on a native dialog: focus is trapped, Escape and a tap outside close it. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      class={styles.sheet}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && ref.current?.close()}
    >
      <div class={styles.sheetBody}>
        <h2 class={styles.sheetTitle}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
