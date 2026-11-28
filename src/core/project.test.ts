import { describe, expect, it } from 'vitest';
import { createProject } from './project';

describe('createProject (FR-PRJ-002)', () => {
  it('starts an Image project with "Lớp 1" and "Lớp 2", enabled and empty', () => {
    const p = createProject('image', (n) => `Lớp ${n}`);
    expect(p.type).toBe('image');
    expect(p.classes.map((c) => c.name)).toEqual(['Lớp 1', 'Lớp 2']);
    expect(p.classes.every((c) => c.enabled && c.samples.length === 0)).toBe(true);
  });

  it('gives every class its own colour slot and a unique id', () => {
    const p = createProject('image', (n) => `Class ${n}`);
    expect(new Set(p.classes.map((c) => c.color)).size).toBe(2);
    expect(new Set(p.classes.map((c) => c.id)).size).toBe(2);
  });
});
