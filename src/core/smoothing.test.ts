import { describe, expect, it } from 'vitest';
import { smoothTowards } from './smoothing';

describe('smoothTowards (FR-PRV-003)', () => {
  it('moves a quarter of the way to the target each frame', () => {
    expect(smoothTowards([0, 1], [1, 0])).toEqual([0.25, 0.75]);
  });

  it('converges on the target without overshooting it', () => {
    let v = [0, 1];
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) { v = smoothTowards(v, [0.8, 0.2]); seen.push(v[0]); }
    expect(Math.max(...seen)).toBeLessThanOrEqual(0.8);
    expect(v[0]).toBeCloseTo(0.8, 3);
    expect(v[1]).toBeCloseTo(0.2, 3);
  });

  it('jumps straight to the target when the class list changes length', () => {
    expect(smoothTowards([0.5], [0.1, 0.9])).toEqual([0.1, 0.9]);
  });
});
