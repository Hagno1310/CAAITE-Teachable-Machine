import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAutosaver, lowOnStorage } from './autosave';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** A write that records when it started and takes `ms` of fake time. */
function writer(ms = 0) {
  const starts: number[] = [];
  let inFlight = 0, maxInFlight = 0;
  const write = async () => {
    starts.push(Date.now());
    inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, ms));
    inFlight--;
  };
  return { write, starts, max: () => maxInFlight };
}

describe('autosave schedule (FR-REC-001)', () => {
  it('writes a change at most 2 s after it happens', async () => {
    const w = writer();
    const t0 = Date.now();
    const a = createAutosaver(w.write, 2000);
    a.changed();
    await vi.advanceTimersByTimeAsync(1999);
    expect(w.starts).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(w.starts).toEqual([t0 + 2000]);
  });

  it('keeps writing every ≤ 2 s while changes keep coming (recording), instead of waiting for a pause', async () => {
    const w = writer();
    const t0 = Date.now();
    const a = createAutosaver(w.write, 2000);
    for (let i = 0; i < 50; i++) { a.changed(); await vi.advanceTimersByTimeAsync(100); } // 5 s of changes
    await vi.advanceTimersByTimeAsync(2000);
    expect(w.starts.map((t) => t - t0)).toEqual([2000, 4000, 6000]);
  });

  it('never runs two writes at once; a change during a slow write is saved right after it', async () => {
    const w = writer(3000);
    const t0 = Date.now();
    const a = createAutosaver(w.write, 2000);
    a.changed();
    await vi.advanceTimersByTimeAsync(2500); // write running (2000 → 5000)
    a.changed();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(w.max()).toBe(1);
    expect(w.starts.map((t) => t - t0)).toEqual([2000, 5000]);
  });

  it('flush() writes pending changes immediately; dispose() drops them', async () => {
    const w = writer();
    const a = createAutosaver(w.write, 2000);
    a.changed();
    const flushed = a.flush();
    await vi.advanceTimersByTimeAsync(0); // the fake write itself awaits a 0 ms timer
    await flushed;
    expect(w.starts).toHaveLength(1);
    a.changed();
    a.dispose();
    await vi.advanceTimersByTimeAsync(5000);
    expect(w.starts).toHaveLength(1);
  });
});

describe('reset and flush ordering', () => {
  it('reset() cancels a pending write and waits for a running one, so nothing is written after it', async () => {
    const w = writer(1000);
    const a = createAutosaver(w.write, 2000);
    a.changed();
    await vi.advanceTimersByTimeAsync(2500); // write running until 3000
    a.changed(); // pending behind it
    let done = false;
    const reset = a.reset().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(499);
    expect(done).toBe(false); // still waiting for the running write
    await vi.advanceTimersByTimeAsync(10_000);
    await reset;
    expect(w.starts).toHaveLength(1); // the pending change was dropped
    a.changed(); // still usable afterwards
    await vi.advanceTimersByTimeAsync(4000);
    expect(w.starts).toHaveLength(2);
  });

  it('flush() resolves only after the newest pending change is written', async () => {
    const w = writer(1000);
    const a = createAutosaver(w.write, 2000);
    a.changed();
    await vi.advanceTimersByTimeAsync(2500); // write 1 running until 3000
    a.changed();
    let done = false;
    const f = a.flush().then(() => { done = true; });
    await vi.advanceTimersByTimeAsync(1400); // write 2 starts at 3000, runs until 4000
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await f;
    expect(w.starts).toHaveLength(2);
  });
});

describe('lowOnStorage (FR-REC-004)', () => {
  it('warns when less than 10% of the quota is left', () => {
    expect(lowOnStorage({ usage: 91, quota: 100 })).toBe(true);
    expect(lowOnStorage({ usage: 89, quota: 100 })).toBe(false);
  });
  it('stays quiet when the browser does not report numbers', () => {
    expect(lowOnStorage({})).toBe(false);
    expect(lowOnStorage({ usage: 5, quota: 0 })).toBe(false);
  });
});
