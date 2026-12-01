
/** How the file left the device. `cancelled` does not count as a backup. */
export type SaveResult = 'saved' | 'shared' | 'downloaded' | 'cancelled';

type PickerWindow = Window & {
  showSaveFilePicker?: (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<{
    createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
  }>;
};

const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError';

/** What `saveTextFile` writes: a name, its text, and the type it is saved as. */
export interface TextFileKind {
  mime: string;
  extension: string;
  description: string;
}

const BACKUP_KIND: TextFileKind = { mime: 'text/plain', extension: '.txt', description: 'Drone logbook backup' };
/** A CSV of flights; a text MIME type, so Web Share accepts it. */
export const CSV_KIND: TextFileKind = { mime: 'text/csv', extension: '.csv', description: 'Flight export' };

/** Saves a backup (`.txt` with a text MIME type because Chromium won't share `.json`). */
export const saveBackupFile = (file: { fileName: string; text: string }): Promise<SaveResult> => saveTextFile(file, BACKUP_KIND);

/** Saves a text file the best way the device has: the save picker, else Web Share with the file, else a download. */
export async function saveTextFile(file: { fileName: string; text: string }, kind: TextFileKind): Promise<SaveResult> {
  const blob = new Blob([file.text], { type: kind.mime });

  const picker = (window as PickerWindow).showSaveFilePicker;
  if (typeof picker === 'function') {
    try {
      const handle = await picker.call(window, {
        suggestedName: file.fileName,
        types: [{ description: kind.description, accept: { [kind.mime]: [kind.extension] } }],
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

  const shared = new File([blob], file.fileName, { type: kind.mime });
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
