import { describe, expect, it } from 'vitest';
import type { Pose } from '@tensorflow-models/posenet';
import { bestPose, MIN_POSE_SCORE } from './pose';

const pose = (score: number): Pose => ({ score, keypoints: [] });

describe('bestPose (FR-SMP-010)', () => {
  it('several people: the most confident one', () => {
    expect(bestPose([pose(0.6), pose(0.9), pose(0.7)])?.score).toBe(0.9);
  });
  it('nobody, or nobody confident enough: none', () => {
    expect(bestPose([])).toBeNull();
    expect(bestPose([pose(MIN_POSE_SCORE - 0.01)])).toBeNull();
    expect(bestPose([pose(MIN_POSE_SCORE)])?.score).toBe(MIN_POSE_SCORE);
  });
});
