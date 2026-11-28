// Recording schedule (FR-SMP-001/002) as a pure state machine over a caller-supplied clock (ms).
export type RecordSettings = { fps: number; holdToRecord: boolean; delaySec: number; durationSec: number };

export type RecorderState =
  | { phase: 'idle' }
  | { phase: 'countdown'; until: number }
  | { phase: 'recording'; nextAt: number; endAt: number | null };

export const IDLE: RecorderState = { phase: 'idle' };

/** FR-SMP-002 defaults; FPS per platform from spike #1 (embedding ≈ 74 ms/sample on a mid-range phone). */
export const defaultRecordSettings = (android: boolean): RecordSettings => ({
  fps: android ? 10 : 24,
  holdToRecord: true,
  delaySec: 2,
  durationSec: 6,
});

export function press(s: RecorderState, cfg: RecordSettings, now: number): RecorderState {
  if (cfg.holdToRecord) return s.phase === 'idle' ? { phase: 'recording', nextAt: now, endAt: null } : s;
  if (s.phase !== 'idle') return IDLE; // second press cancels
  return cfg.delaySec > 0 ? { phase: 'countdown', until: now + cfg.delaySec * 1000 } : startTimed(now, cfg);
}

export function release(s: RecorderState, cfg: RecordSettings): RecorderState {
  return cfg.holdToRecord ? IDLE : s;
}

export function tick(s: RecorderState, cfg: RecordSettings, now: number): { state: RecorderState; capture: boolean; countdown?: number } {
  if (s.phase === 'countdown') {
    if (now < s.until) return { state: s, capture: false, countdown: Math.ceil((s.until - now) / 1000) };
    s = startTimed(now, cfg);
  }
  if (s.phase !== 'recording') return { state: s, capture: false };
  if (s.endAt !== null && now >= s.endAt) return { state: IDLE, capture: false };
  if (now < s.nextAt) return { state: s, capture: false };
  // Schedule from the later of "on time" and "now": a slow consumer drops frames instead of bursting.
  const interval = 1000 / cfg.fps;
  return { state: { ...s, nextAt: Math.max(s.nextAt + interval, now + interval * 0.5) }, capture: true };
}

function startTimed(now: number, cfg: RecordSettings): RecorderState {
  return { phase: 'recording', nextAt: now, endAt: now + cfg.durationSec * 1000 };
}
