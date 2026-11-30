import { useEffect, useState } from 'preact/hooks';
import type { Logbook } from '../logbook';
import { useLogbook } from './logbook-context';

/**
 * Runs a logbook query and runs it again after every change to the logbook.
 * Returns `undefined` until the first answer arrives. `deps` re-run it when the inputs change.
 */
export function useQuery<T>(query: (logbook: Logbook) => Promise<T>, deps: unknown[] = []): T | undefined {
  const logbook = useLogbook();
  const [result, setResult] = useState<{ value: T } | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const run = () => void query(logbook).then((value) => live && setResult({ value }));
    run();
    const unsubscribe = logbook.subscribe(run);
    return () => {
      live = false;
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [logbook, ...deps]);
  return result?.value;
}
