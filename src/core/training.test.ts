import { describe, expect, it } from 'vitest';
import type { ClassDef, Project } from './project';
import { trainingReadiness } from './training';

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
