// Training settings (FR-TRN-002/004).
import type { TrainingSettings } from './classifier';
import type { Project } from './project';
import { TEST_FRACTION } from './training';

export const BATCH_SIZES = [16, 32, 64, 128, 256, 512] as const;
export const MAX_EPOCHS = 1000;

export type SettingsCheck = { ok: true } | { ok: false; field: keyof TrainingSettings };

export function validateSettings(s: TrainingSettings): SettingsCheck {
  if (!Number.isInteger(s.epochs) || s.epochs < 1 || s.epochs > MAX_EPOCHS) return { ok: false, field: 'epochs' };
  if (!(s.learningRate > 0 && s.learningRate <= 1)) return { ok: false, field: 'learningRate' };
  if (!(BATCH_SIZES as readonly number[]).includes(s.batchSize)) return { ok: false, field: 'batchSize' };
  return { ok: true };
}

/** Samples the head is fitted on: enabled classes, each minus its floor(15%) test split. */
export const trainingSampleCount = (p: Project) =>
  p.classes.filter((c) => c.enabled).reduce((n, c) => n + c.samples.length - Math.floor(c.samples.length * TEST_FRACTION), 0);

export function effectiveBatchSize(batchSize: number, trainCount: number): { batchSize: number; reduced: boolean } {
  return trainCount > 0 && batchSize > trainCount ? { batchSize: trainCount, reduced: true } : { batchSize, reduced: false };
}
