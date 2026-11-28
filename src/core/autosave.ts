// Autosave schedule (FR-REC-001, ADR-0005): a change is written at most `maxDelayMs` after it happens — a steady
// stream of changes (webcam recording) still gets written every `maxDelayMs` — and writes never overlap.

export type Autosaver = {
  changed(): void;
  /** Writes pending changes now; resolves once the newest one is stored. */
  flush(): Promise<void>;
  /** Drops pending changes and waits for a running write, so nothing is written after it resolves. */
  reset(): Promise<void>;
  dispose(): void;
};

export function createAutosaver(write: () => Promise<void>, maxDelayMs = 2000): Autosaver {
  let pendingSince: number | null = null; // first change not yet written
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running: Promise<void> | null = null;
  let disposed = false;

  const stopTimer = () => { if (timer) clearTimeout(timer); timer = null; };

  const arm = () => {
    if (disposed || running || timer || pendingSince === null) return;
    // The deadline belongs to the oldest unsaved change; if a slow write already used it up, save at once.
    const wait = pendingSince + maxDelayMs - Date.now();
    if (wait <= 0) void run();
    else timer = setTimeout(run, wait);
  };

  const run = async (): Promise<void> => {
    timer = null;
    if (disposed || pendingSince === null) return;
    pendingSince = null;
    running = write().catch(() => { if (!disposed) pendingSince ??= Date.now(); }); // failed: retry like a new change
    await running;
    running = null;
    arm();
  };

  return {
    changed() {
      if (disposed) return;
      pendingSince ??= Date.now();
      arm();
    },
    async flush() {
      if (running) await running; // its continuation may already start the next write…
      stopTimer();
      if (pendingSince !== null) await run();
      if (running) await running; // …which this waits for
    },
    async reset() {
      pendingSince = null;
      stopTimer();
      while (running) await running;
      pendingSince = null; // a write that failed meanwhile must not come back
      stopTimer();
    },
    dispose() {
      disposed = true;
      stopTimer();
    },
  };
}

/** FR-REC-004: less than 10% of the storage quota left. */
export const lowOnStorage = ({ usage, quota }: { usage?: number; quota?: number }) =>
  !!usage && !!quota && quota > 0 && usage / quota > 0.9;
