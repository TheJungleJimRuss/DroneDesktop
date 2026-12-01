// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeSheet } from './close-sheet';
import { Sheet, SheetCloseButton } from './Sheet';

beforeAll(() => {
  // jsdom has no modal dialog yet: opening one just sets the attribute
  const proto = HTMLDialogElement.prototype as { showModal?: () => void };
  proto.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Records, at each close() call, whether data-closing was set on the dialog. */
function spyClose() {
  const seen: boolean[] = [];
  const original = HTMLDialogElement.prototype.close;
  vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
    seen.push(this.hasAttribute('data-closing'));
    original.call(this);
  });
  return seen;
}

function openSheet() {
  const onClose = vi.fn();
  render(
    <Sheet title="Test sheet" onClose={onClose}>
      <SheetCloseButton>Cancel</SheetCloseButton>
    </Sheet>,
  );
  return { onClose, dialog: screen.getByRole('dialog', { name: 'Test sheet' }) as HTMLDialogElement };
}

describe('closeSheet', () => {
  it('sets data-closing before close() when the browser cannot animate a top-layer exit', async () => {
    const seen = spyClose();
    const { dialog } = openSheet();
    const closing = closeSheet(dialog);
    expect(dialog.hasAttribute('data-closing')).toBe(true);
    await closing;
    expect(seen).toEqual([true]);
    expect(dialog.open).toBe(false);
    expect(dialog.hasAttribute('data-closing')).toBe(false);
  });

  it('closes once when called twice', async () => {
    const seen = spyClose();
    const { dialog, onClose } = openSheet();
    await Promise.all([closeSheet(dialog), closeSheet(dialog)]);
    expect(seen).toHaveLength(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes straight away under reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const seen = spyClose();
    const { dialog } = openSheet();
    await closeSheet(dialog);
    expect(seen).toEqual([false]);
    expect(dialog.open).toBe(false);
  });

  it('leaves the dialog open when data-closing is removed mid-exit', async () => {
    const { dialog } = openSheet();
    const closing = closeSheet(dialog);
    dialog.removeAttribute('data-closing');
    await closing;
    expect(dialog.open).toBe(true);
  });
});

describe('Sheet', () => {
  it('routes Escape (cancel) through closeSheet: data-closing first, then closed, onClose once', async () => {
    const seen = spyClose();
    const { dialog, onClose } = openSheet();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(dialog.hasAttribute('data-closing')).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(dialog.open).toBe(false));
    expect(seen).toEqual([true]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes through closeSheet from a tap outside and from its own Cancel button', async () => {
    const { dialog, onClose } = openSheet();
    fireEvent.click(dialog);
    expect(dialog.hasAttribute('data-closing')).toBe(true);
    await waitFor(() => expect(dialog.open).toBe(false));
    expect(onClose).toHaveBeenCalledTimes(1);

    cleanup();
    const second = openSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(second.dialog.hasAttribute('data-closing')).toBe(true);
    await waitFor(() => expect(second.dialog.open).toBe(false));
    expect(second.onClose).toHaveBeenCalledTimes(1);
  });
});
