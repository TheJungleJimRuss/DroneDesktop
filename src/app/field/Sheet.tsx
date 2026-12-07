import { createContext, type ButtonHTMLAttributes, type ComponentChildren } from 'preact';
import { useContext, useEffect, useRef } from 'preact/hooks';
import { useHoldSync } from '../sync/holds';
import { closeSheet } from './close-sheet';
import styles from './Field.module.css';

const SheetClose = createContext<() => void>(() => {});

/** Closes the surrounding Sheet with its exit motion; its onClose runs once the dialog has closed. */
export function useSheetClose(): () => void {
  return useContext(SheetClose);
}

/** A sheet's own Cancel / Close / Back button: plays the exit, then the sheet's onClose runs. */
export function SheetCloseButton(props: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'onClick'>) {
  const close = useSheetClose();
  return <button {...props} type="button" onClick={close} />;
}

/**
 * A bottom sheet on a native dialog: focus is trapped; Escape, a tap outside and SheetCloseButton play the exit
 * (closeSheet) and then call onClose once, from the dialog's close event.
 */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useHoldSync();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  const close = () => {
    if (ref.current) void closeSheet(ref.current);
  };
  return (
    <dialog
      ref={ref}
      class={styles.sheet}
      aria-label={title}
      onClose={onClose}
      onCancel={(event) => (event.preventDefault(), close())}
      onClick={(event) => event.target === ref.current && close()}
    >
      <SheetClose.Provider value={close}>
        <div class={styles.sheetBody}>
          <h2 class={styles.sheetTitle}>{title}</h2>
          {children}
        </div>
      </SheetClose.Provider>
    </dialog>
  );
}
