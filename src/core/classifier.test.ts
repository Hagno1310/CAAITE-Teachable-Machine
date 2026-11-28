import * as tf from '@tensorflow/tfjs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ClassDef, Project } from './project';
import { DEFAULT_SETTINGS, predict, trainClassifier } from './classifier';
import { seededRandom } from './training';

const DIM = 8;
const rng = seededRandom(3);
const near = (centre: number) => Float32Array.from({ length: DIM }, () => centre + (rng() - 0.5) * 0.6);
const cls = (id: string, centre: number, n: number, enabled = true): ClassDef => ({
  id, name: id, color: 1, enabled,
  samples: Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, thumb: '', embedding: near(centre) })),
});

beforeAll(async () => { await tf.setBackend('cpu'); });

describe('trainClassifier + predict (FR-TRN-002/005, FR-PRV-002)', () => {
  const project: Project = { type: 'image', classes: [cls('A', 1, 20), cls('off', 0, 20, false), cls('B', -1, 20)] };

  it('learns separable classes, reports every epoch, and predicts the right class', async () => {
    const epochs: number[] = [];
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 30 }, { random: seededRandom(1), onEpoch: (e) => epochs.push(e) });
    expect(model.classIds).toEqual(['A', 'B']); // disabled classes are not part of the model
    expect(epochs).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    const pA = await predict(model, near(1));
    const pB = await predict(model, near(-1));
    expect(pA[0]).toBeGreaterThan(0.9);
    expect(pB[1]).toBeGreaterThan(0.9);
    expect(pA[0] + pA[1]).toBeCloseTo(1, 5);
    model.dispose();
  });

  it('leaves no tensors behind after training, predicting and disposing (NFR-REL-002)', async () => {
    const before = tf.memory().numTensors;
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 3 }, { random: seededRandom(2) });
    await predict(model, near(1));
    model.dispose();
    expect(tf.memory().numTensors).toBe(before);
  });
  it('stops within an epoch when aborted, rejects with AbortError and leaks nothing (FR-TRN-006)', async () => {
    const before = tf.memory().numTensors;
    const controller = new AbortController();
    const epochs: number[] = [];
    const run = trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 50 }, {
      random: seededRandom(4),
      signal: controller.signal,
      onEpoch: (e) => { epochs.push(e); if (e === 2) controller.abort(); },
    });
    await expect(run).rejects.toMatchObject({ name: 'AbortError' });
    expect(Math.max(...epochs)).toBeLessThanOrEqual(3);
    expect(tf.memory().numTensors).toBe(before);
  });
  it('reports per-epoch history and an evaluation on the held-out 15% (FR-TRN-012/003)', async () => {
    // C points in its own direction (alternating signs): on the same axis as A it could absorb A's test samples,
    // since the head's initial weights are not seeded.
    const c = cls('C', 0, 5);
    c.samples.forEach((s) => s.embedding.forEach((_, k, e) => { e[k] = (k % 2 ? 2 : -2) + (rng() - 0.5) * 0.6; }));
    const p: Project = { type: 'image', classes: [cls('A', 1, 20), cls('B', -1, 20), c] };
    const model = await trainClassifier(p, { ...DEFAULT_SETTINGS.image, epochs: 25 }, { random: seededRandom(5) });
    const r = model.report!;
    expect(r.history).toHaveLength(25);
    expect(r.history.every((h) => typeof h.acc === 'number' && typeof h.loss === 'number' && typeof h.valAcc === 'number')).toBe(true);
    // floor(15% of 20) = 3 test samples for A and B; C (5 samples) has none → N/A.
    expect(r.confusion.map((row) => row.reduce((a, b) => a + b, 0))).toEqual([3, 3, 0]);
    expect(r.confusion[0][0]).toBe(3);
    expect(r.confusion[1][1]).toBe(3);
    expect(r.perClass).toEqual([1, 1, null]);
    model.dispose();
  });
});
