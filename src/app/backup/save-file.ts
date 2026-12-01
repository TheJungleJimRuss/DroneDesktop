import type { BackupFile } from '../../logbook';

/** How the file left the device. `cancelled` does not count as a backup. */
export type SaveResult = 'saved' | 'shared' | 'downloaded' | 'cancelled';

type PickerWindow = Window & {
  showSaveFilePicker?: (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{
    createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
  }>;
};

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/**
 * Saves a backup the best way the device has: the save picker, else Web Share with the file, else a
 * download. `.txt` with a text MIME type because Chromium won't share `.json`.
 */
export async function saveBackupFile(file: BackupFile): Promise<SaveResult> {
  const blob = new Blob([file.text], { type: 'text/plain' });

  const picker = (window as PickerWindow).showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker.call(window, {
        suggestedName: file.fileName,
        types: [{ description: 'Drone logbook backup', accept: { 'text/plain': ['.txt'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'saved';
    } catch (error) {
      if (isAbort(error)) return 'cancelled';
      // any other failure: fall through to the next method
    }
  }

  const shared = new File([blob], file.fileName, { type: 'text/plain' });
  if (typeof navigator.canShare === 'function' && typeof navigator.share === 'function' && navigator.canShare({ files: [shared] })) {
    try {
      await navigator.share({ files: [shared] });
      return 'shared';
    } catch (error) {
      if (isAbort(error)) return 'cancelled';
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
