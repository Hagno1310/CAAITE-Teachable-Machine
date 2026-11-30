import type { Project } from './project';

export type Readiness = { ok: true } | { ok: false; reason: 'needTwoClasses' } | { ok: false; reason: 'emptyClass'; className: string }
  | { ok: false; reason: 'needBackground'; have: number; need: number } // Audio: seconds of background noise
  | { ok: false; reason: 'tooFewSamples'; className: string; have: number; need: number };

/** FR-TRN-011: Audio needs 20 one-second samples of background noise and 8 samples in every other class. */
export const AUDIO_MIN = { backgroundSeconds: 20, perClass: 8 };

/** FR-TRN-001: train only with ≥ 2 enabled classes, each holding ≥ 1 sample (Audio: FR-TRN-011 below). */
export function trainingReadiness(project: Project): Readiness {
  const enabled = project.classes.filter((c) => c.enabled);
  if (enabled.length < 2) return { ok: false, reason: 'needTwoClasses' };
  if (project.type === 'audio') {
    const bg = enabled.find((c) => c.background);
    if (bg && bg.samples.length < AUDIO_MIN.backgroundSeconds) return { ok: false, reason: 'needBackground', have: bg.samples.length, need: AUDIO_MIN.backgroundSeconds };
    const few = enabled.find((c) => !c.background && c.samples.length < AUDIO_MIN.perClass);
    return few ? { ok: false, reason: 'tooFewSamples', className: few.name, have: few.samples.length, need: AUDIO_MIN.perClass } : { ok: true };
  }
  const empty = enabled.find((c) => c.samples.length === 0);
  return empty ? { ok: false, reason: 'emptyClass', className: empty.name } : { ok: true };
}

export const TEST_FRACTION = 0.15;

/** Mulberry32: tiny seeded PRNG so splits are reproducible in tests. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FR-TRN-003: per-class shuffle, hold out floor(15%) for the test split (a small class keeps all for training). */
export function splitTrainTest<T>(items: readonly T[], random: () => number): { train: T[]; test: T[] } {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const nTest = Math.floor(items.length * TEST_FRACTION);
  return { train: shuffled.slice(nTest), test: shuffled.slice(0, nTest) };
}

export type ModelStatus = 'none' | 'current' | 'stale';

/**
 * FR-TRN-013. Projects are immutable values: any edit produces a new object, so identity with the snapshot the
 * last successful training used is exactly "nothing changed since".
 */
export const modelStatus = (trainedOn: Project | null, project: Project): ModelStatus =>
  !trainedOn ? 'none' : trainedOn === project ? 'current' : 'stale';

export type TrainingErrorKind = 'aborted' | 'memory' | 'webgl' | 'unknown';

/** FR-TRN-008: what went wrong, so the UI can suggest a fix (fewer samples/batch, or the WASM backend). */
export function trainingErrorKind(e: unknown): TrainingErrorKind {
  if (e instanceof Error && e.name === 'AbortError') return 'aborted';
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  if (/context lost|CONTEXT_LOST/i.test(msg)) return 'webgl';
  if (/out of memory|allocation failed|greater than WebGL maximum|(unable|failed) to create (WebGLTexture|texture|frame ?buffer)/i.test(msg) || /\bOOM\b/.test(msg)) return 'memory';
  return 'unknown';
}

/** FR-SMP-015: spike #1 measured ~70 s for 500 samples on a mid-range phone; above that, warn (never block). */
export const SLOW_TRAINING_SAMPLES = 500;
export const slowTrainingWarning = (project: Project, android: boolean) =>
  android && project.classes.reduce((n, c) => n + c.samples.length, 0) > SLOW_TRAINING_SAMPLES;
