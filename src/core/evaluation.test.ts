import { describe, expect, it } from 'vitest';
import { confusionMatrix, perClassAccuracy } from './evaluation';

describe('confusion matrix (FR-TRN-012)', () => {
  it('counts rows = actual class, columns = predicted class', () => {
    expect(confusionMatrix([0, 0, 0, 1, 1, 2], [0, 1, 0, 1, 2, 2], 3)).toEqual([
      [2, 1, 0],
      [0, 1, 1],
      [0, 0, 1],
    ]);
  });
});

describe('per-class accuracy (FR-TRN-003)', () => {
  it('is the diagonal over the row total, and null (N/A) for a class with no test samples', () => {
    expect(perClassAccuracy([[3, 1, 0], [0, 0, 0], [1, 1, 2]])).toEqual([0.75, null, 0.5]);
  });
});
