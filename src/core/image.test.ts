import { describe, expect, it } from 'vitest';
import { centreSquare } from './image';

describe('centreSquare (FR-SMP-004)', () => {
  it('crops the middle of a landscape image', () => {
    expect(centreSquare(640, 480)).toEqual({ sx: 80, sy: 0, size: 480 });
  });
  it('crops the middle of a portrait image', () => {
    expect(centreSquare(300, 500)).toEqual({ sx: 0, sy: 100, size: 300 });
  });
  it('keeps a square image whole, and rounds odd margins down', () => {
    expect(centreSquare(224, 224)).toEqual({ sx: 0, sy: 0, size: 224 });
    expect(centreSquare(101, 100)).toEqual({ sx: 0, sy: 0, size: 100 });
  });
});
