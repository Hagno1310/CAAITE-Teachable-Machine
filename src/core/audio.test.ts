import { describe, expect, it } from 'vitest';
import { splitChunks } from './audio';

describe('splitChunks (FR-SMP-011/012)', () => {
  const rec = (n: number) => Float32Array.from({ length: n }, (_, i) => i);

  it('cuts a recording into whole chunks, in order', () => {
    const parts = splitChunks(rec(15), 5);
    expect(parts.map((p) => Array.from(p))).toEqual([[0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [10, 11, 12, 13, 14]]);
  });

  it('drops the unfinished chunk of an interrupted recording, keeps the whole ones', () => {
    expect(splitChunks(rec(13), 5)).toHaveLength(2);
    expect(splitChunks(rec(4), 5)).toHaveLength(0);
  });

  it('returns copies, so the recording buffer can be reused', () => {
    const r = rec(10);
    const [first] = splitChunks(r, 5);
    r[0] = 99;
    expect(first[0]).toBe(0);
  });
});
