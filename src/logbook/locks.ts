/** Locks shared by every tab of the app: the part of the Web Locks API sync uses. */
export interface Locks {
  /** Runs `task` once nobody else holds `name`, and holds it until the task settles (or its tab goes away). */
  request<T>(name: string, task: () => Promise<T>): Promise<T>;
  /** The names held right now, in any tab. */
  held(): Promise<string[]>;
}

/** Locks within this page only, where there are no Web Locks (and for tests). */
export function memoryLocks(): Locks {
  const tails = new Map<string, Promise<unknown>>();
  const holding: string[] = [];
  return {
    request(name, task) {
      const run = (tails.get(name) ?? Promise.resolve()).then(async () => {
        holding.push(name);
        try {
          return await task();
        } finally {
          holding.splice(holding.indexOf(name), 1);
        }
      });
      tails.set(
        name,
        run.catch(() => {}),
      );
      return run;
    },
    held: async () => [...holding],
  };
}

const pageLocks = memoryLocks();

export function defaultLocks(): Locks {
  const manager = typeof navigator !== 'undefined' ? navigator.locks : undefined;
  if (!manager) return pageLocks;
  return {
    request: (name, task) => manager.request(name, task),
    held: async () => ((await manager.query()).held ?? []).map((lock) => lock.name ?? ''),
  };
}
