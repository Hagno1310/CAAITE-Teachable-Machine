import { describe, expect, it } from 'vitest';
import type { ClassDef, Project } from './project';
import { slowTrainingWarning, trainingReadiness } from './training';

const sample = () => ({ id: crypto.randomUUID(), thumb: '', embedding: new Float32Array(4) });
const cls = (name: string, samples: number, enabled = true): ClassDef => ({
  id: name, name, color: 1, enabled, samples: Array.from({ length: samples }, sample),
});
const project = (...classes: ClassDef[]): Project => ({ type: 'image', classes });

describe('trainingReadiness (FR-TRN-001)', () => {
  it('is ready with two enabled classes that each have a sample', () => {
    expect(trainingReadiness(project(cls('A', 1), cls('B', 3)))).toEqual({ ok: true });
  });

  it('names the first enabled class that has no samples', () => {
    expect(trainingReadiness(project(cls('A', 2), cls('B', 0)))).toEqual({ ok: false, reason: 'emptyClass', className: 'B' });
  });

  it('needs at least two enabled classes; disabled classes do not count and are not reported as empty', () => {
    expect(trainingReadiness(project(cls('A', 5), cls('B', 0, false)))).toEqual({ ok: false, reason: 'needTwoClasses' });
    expect(trainingReadiness(project(cls('A', 5)))).toEqual({ ok: false, reason: 'needTwoClasses' });
  });
});

import { seededRandom, splitTrainTest } from './training';

describe('splitTrainTest (FR-TRN-003)', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);

  it('holds out 15% of a class for testing (rounded down) and trains on the rest', () => {
    const { train, test } = splitTrainTest(items, seededRandom(1));
    expect(test).toHaveLength(3);
    expect(train).toHaveLength(17);
    expect([...train, ...test].sort((a, b) => a - b)).toEqual(items);
  });

  it('keeps every sample for training when a class is too small to spare a test sample', () => {
    expect(splitTrainTest([1, 2, 3, 4, 5, 6], seededRandom(1))).toEqual({ train: expect.any(Array), test: [] });
    expect(splitTrainTest([7], seededRandom(1)).train).toEqual([7]);
  });

  it('is reproducible for the same seed and shuffles differently for another seed', () => {
    expect(splitTrainTest(items, seededRandom(42))).toEqual(splitTrainTest(items, seededRandom(42)));
    expect(splitTrainTest(items, seededRandom(42)).test).not.toEqual(splitTrainTest(items, seededRandom(7)).test);
  });
});

import { modelStatus } from './training';
import { addSample, renameClass } from './classes';

describe('modelStatus (FR-TRN-013)', () => {
  const p = project(cls('A', 1), cls('B', 1));
  it('is "none" without a model', () => {
    expect(modelStatus(null, p)).toBe('none');
  });
  it('is "current" while the data is exactly what the model was trained on', () => {
    expect(modelStatus(p, p)).toBe('current');
  });
  it('is "stale" after any class or sample change since that training', () => {
    expect(modelStatus(p, addSample(p, 'A', { id: 'x', thumb: '', embedding: new Float32Array(4) }))).toBe('stale');
    expect(modelStatus(p, renameClass(p, 'B', 'C'))).toBe('stale');
  });
});

import { trainingErrorKind } from './training';

describe('trainingErrorKind (FR-TRN-008)', () => {
  it('recognises GPU memory exhaustion', () => {
    expect(trainingErrorKind(new Error('Failed to compile fragment shader: out of memory'))).toBe('memory');
    expect(trainingErrorKind(new Error('Requested texture size [16384x16384] greater than WebGL maximum'))).toBe('memory');
    expect(trainingErrorKind(new RangeError('Array buffer allocation failed'))).toBe('memory');
    expect(trainingErrorKind(new Error('Unable to create WebGLTexture.'))).toBe('memory');
    expect(trainingErrorKind(new Error('Failed to create texture'))).toBe('memory');
    expect(trainingErrorKind(new Error('Unable to create frame buffer'))).toBe('memory');
  });
  it('recognises a lost WebGL context', () => {
    expect(trainingErrorKind(new Error('WebGL context lost.'))).toBe('webgl');
    expect(trainingErrorKind(new Error('CONTEXT_LOST_WEBGL'))).toBe('webgl');
  });
  it('treats a user stop separately and anything else as unknown', () => {
    expect(trainingErrorKind(new DOMException('Training stopped', 'AbortError'))).toBe('aborted');
    expect(trainingErrorKind(new Error('boom'))).toBe('unknown');
  });
});

describe('slowTrainingWarning (FR-SMP-015, spike #1: 500 samples ≈ 70 s on a mid-range phone)', () => {
  it('warns on Android above 500 samples, not at 500', () => {
    expect(slowTrainingWarning(project(cls('A', 300), cls('B', 201)), true)).toBe(true);
    expect(slowTrainingWarning(project(cls('A', 300), cls('B', 200)), true)).toBe(false);
  });
  it('counts every sample in the project, disabled classes included ("mỗi dự án")', () => {
    expect(slowTrainingWarning(project(cls('A', 300), cls('B', 201, false)), true)).toBe(true);
  });
  it('never warns on desktop', () => {
    expect(slowTrainingWarning(project(cls('A', 3000), cls('B', 3000)), false)).toBe(false);
  });
});

describe('trainingReadiness for Audio (FR-TRN-011)', () => {
  const audio = (...classes: ClassDef[]): Project => ({ type: 'audio', classes });
  const bg = (n: number): ClassDef => ({ ...cls('Tiếng ồn nền', n), background: true });

  it('needs 20 seconds of background noise, and reports how far along it is', () => {
    expect(trainingReadiness(audio(bg(12), cls('Vỗ tay', 8)))).toEqual({ ok: false, reason: 'needBackground', have: 12, need: 20 });
  });

  it('needs 8 samples in every other enabled class', () => {
    expect(trainingReadiness(audio(bg(20), cls('Vỗ tay', 7)))).toEqual({ ok: false, reason: 'tooFewSamples', className: 'Vỗ tay', have: 7, need: 8 });
    expect(trainingReadiness(audio(bg(20), cls('Vỗ tay', 8), cls('Huýt sáo', 2, false)))).toEqual({ ok: true });
  });

  it('still needs a second class', () => {
    expect(trainingReadiness(audio(bg(25)))).toEqual({ ok: false, reason: 'needTwoClasses' });
  });
});
