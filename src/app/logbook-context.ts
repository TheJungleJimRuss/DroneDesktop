import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { Logbook } from '../logbook';

export const LogbookContext = createContext<Logbook | null>(null);

/** The app's logbook, opened once in main.tsx before the first render. */
export function useLogbook(): Logbook {
  const logbook = useContext(LogbookContext);
  if (!logbook) throw new Error('useLogbook() outside <LogbookContext.Provider>');
  return logbook;
}
