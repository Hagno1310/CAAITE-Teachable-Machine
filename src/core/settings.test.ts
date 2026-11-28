import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from './classifier';
import type { ClassDef, Project } from './project';
import { BATCH_SIZES, effectiveBatchSize, trainingSampleCount, validateSettings } from './settings';

const ok = DEFAULT_SETTINGS.image;

describe('validateSettings (FR-TRN-002)', () => {
  it('accepts the Teachable Machine defaults of every project type', () => {
    for (const s of Object.values(DEFAULT_SETTINGS)) expect(validateSettings(s)).toEqual({ ok: true });
  });

  it('accepts whole epochs from 1 to 1000 only', () => {
    expect(validateSettings({ ...ok, epochs: 1 })).toEqual({ ok: true });
    expect(validateSettings({ ...ok, epochs: 1000 })).toEqual({ ok: true });
    for (const epochs of [0, 1001, 2.5, NaN]) expect(validateSettings({ ...ok, epochs })).toEqual({ ok: false, field: 'epochs' });
  });

  it('accepts a learning rate above 0 and at most 1', () => {
    expect(validateSettings({ ...ok, learningRate: 1 })).toEqual({ ok: true });
    for (const learningRate of [0, -0.1, 1.5, NaN]) expect(validateSettings({ ...ok, learningRate })).toEqual({ ok: false, field: 'learningRate' });
  });

  it('accepts only the offered batch sizes 16–512', () => {
    expect(BATCH_SIZES).toEqual([16, 32, 64, 128, 256, 512]);
    expect(validateSettings({ ...ok, batchSize: 20 })).toEqual({ ok: false, field: 'batchSize' });
  });
});

const cls = (n: number, enabled = true): ClassDef => ({
  id: String(Math.random()), name: 'x', color: 1, enabled, samples: Array.from({ length: n }, (_, i) => ({ id: String(i), thumb: '', embedding: new Float32Array(1) })),
});

describe('batch size against the data (FR-TRN-004)', () => {
  it('counts the samples that will actually be trained on: enabled classes, minus the 15% test split', () => {
    const p: Project = { type: 'image', classes: [cls(20), cls(6), cls(50, false)] };
    expect(trainingSampleCount(p)).toBe(17 + 6);
  });

  it('shrinks the batch to the number of training samples and says so', () => {
    expect(effectiveBatchSize(16, 10)).toEqual({ batchSize: 10, reduced: true });
    expect(effectiveBatchSize(16, 40)).toEqual({ batchSize: 16, reduced: false });
  });
});
