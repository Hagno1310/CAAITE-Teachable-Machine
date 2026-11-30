import { describe, expect, it } from 'vitest';
import type { ClassDef } from './project';
import { checkClassName, MAX_CLASS_NAME } from './classes';

const cls = (id: string, name: string): ClassDef => ({ id, name, color: 1, enabled: true, samples: [] });
const classes = [cls('a', 'Mèo'), cls('b', 'Chó')];

describe('checkClassName (FR-CLS-002/003)', () => {
  it('accepts a new name, trimmed', () => {
    expect(checkClassName('  Cá vàng ', classes, 'a')).toEqual({ kind: 'ok', name: 'Cá vàng' });
  });

  it('keeps the old name when the input is empty or only spaces', () => {
    expect(checkClassName('   ', classes, 'a')).toEqual({ kind: 'unchanged' });
  });

  it('caps the name at 50 characters, counting Vietnamese letters as one', () => {
    const long = 'Ạ'.repeat(60);
    expect(checkClassName(long, classes, 'a')).toEqual({ kind: 'ok', name: 'Ạ'.repeat(MAX_CLASS_NAME) });
    expect(MAX_CLASS_NAME).toBe(50);
  });

  it('rejects a name used by another class, ignoring case and Unicode composition', () => {
    const decomposedMeo = 'mèo'; // "mèo" typed with a combining grave accent
    expect(checkClassName(decomposedMeo, classes, 'b')).toEqual({ kind: 'duplicate' });
    expect(checkClassName('CHÓ', classes, 'a')).toEqual({ kind: 'duplicate' });
  });

  it('lets a class keep (or re-case) its own name', () => {
    expect(checkClassName('MÈO', classes, 'a')).toEqual({ kind: 'ok', name: 'MÈO' });
  });
});

import { addClass, clearSamples, removeClass, removeSample, renameClass, restoreClass, restoreSample, setEnabled, tooManyClasses } from './classes';
import { createProject, type Project } from './project';

const name = (n: number) => `Lớp ${n}`;
const sample = (id: string) => ({ id, thumb: '', embedding: new Float32Array(1) });
const withSamples = (p: Project, classIndex: number, ids: string[]): Project => ({
  ...p, classes: p.classes.map((c, i) => (i === classIndex ? { ...c, samples: ids.map(sample) } : c)),
});

describe('project operations', () => {
  it('adds "Lớp N" with the next free number and the next unused colour (FR-CLS-001)', () => {
    let p = createProject('image', name);
    p = addClass(p, name);
    expect(p.classes.map((c) => c.name)).toEqual(['Lớp 1', 'Lớp 2', 'Lớp 3']);
    expect(p.classes.map((c) => c.color)).toEqual([1, 2, 3]);
    p = { ...p, classes: p.classes.map((c, i) => (i === 2 ? { ...c, name: 'lớp 4' } : c)) };
    expect(addClass(p, name).classes.at(-1)!.name).toBe('Lớp 5'); // "lớp 4" is taken, ignoring case
  });

  it('cycles colours once all eight are in use', () => {
    let p = createProject('image', name);
    for (let i = 0; i < 7; i++) p = addClass(p, name);
    expect(p.classes.map((c) => c.color)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 1]);
  });

  it('restores a deleted class at its old position even after other changes (FR-CLS-004)', () => {
    let p = addClass(createProject('image', name), name); // 1, 2, 3
    const { project, removed } = removeClass(p, p.classes[1].id);
    p = addClass(project, name); // something else happens during the undo window
    expect(restoreClass(p, removed).classes.map((c) => c.name)).toEqual(['Lớp 1', 'Lớp 2', 'Lớp 3', 'Lớp 4']);
  });

  it('restores a deleted sample at its old position in its class (FR-SMP-007)', () => {
    let p = withSamples(createProject('image', name), 0, ['s1', 's2', 's3']);
    const { project, removed } = removeSample(p, p.classes[0].id, 's2');
    expect(project.classes[0].samples.map((s) => s.id)).toEqual(['s1', 's3']);
    p = restoreSample(project, removed);
    expect(p.classes[0].samples.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
  });

  it('ignores restoring a sample whose class no longer exists', () => {
    const p = withSamples(createProject('image', name), 0, ['s1']);
    const { project, removed } = removeSample(p, p.classes[0].id, 's1');
    const gone = removeClass(project, p.classes[0].id).project;
    expect(restoreSample(gone, removed)).toBe(gone);
  });

  it('disables/enables a class and clears all its samples (FR-CLS-005/006)', () => {
    let p = withSamples(createProject('image', name), 1, ['a', 'b']);
    const id = p.classes[1].id;
    p = setEnabled(p, id, false);
    expect(p.classes[1].enabled).toBe(false);
    p = clearSamples(p, id);
    expect(p.classes[1].samples).toEqual([]);
    expect(setEnabled(p, id, true).classes[1].enabled).toBe(true);
  });

  it('warns above 30 classes (FR-CLS-008)', () => {
    let p = createProject('image', name);
    for (let i = 0; i < 28; i++) p = addClass(p, name);
    expect(tooManyClasses(p)).toBe(false); // 30
    expect(tooManyClasses(addClass(p, name))).toBe(true); // 31
  });
});

describe('restoreClass keeps names unique (FR-CLS-003)', () => {
  it('renames the restored class when its name was taken meanwhile', () => {
    let p = addClass(createProject('image', name), name); // Lớp 1, 2, 3
    const { project, removed } = removeClass(p, p.classes[1].id); // remove Lớp 2
    p = { ...project, classes: project.classes.map((c, i) => (i === 0 ? { ...c, name: 'lớp 2' } : c)) };
    expect(restoreClass(p, removed).classes.map((c) => c.name)).toEqual(['lớp 2', 'Lớp 2 (2)', 'Lớp 3']);
  });
});

import { toggleEnabled } from './classes';
describe('toggleEnabled', () => {
  it('flips from the current state, so two toggles cancel out', () => {
    const p = createProject('image', name);
    const id = p.classes[0].id;
    expect(toggleEnabled(toggleEnabled(p, id), id).classes[0].enabled).toBe(true);
    expect(toggleEnabled(p, id).classes[0].enabled).toBe(false);
  });
});


describe('background noise class (FR-PRJ-002, FR-CLS-009)', () => {
  const p = createProject('audio', (n) => `Lớp ${n}`, 'Tiếng ồn nền');

  it('a new Audio project starts with background noise first, then "Lớp 2"', () => {
    expect(p.classes.map((c) => [c.name, !!c.background])).toEqual([['Tiếng ồn nền', true], ['Lớp 2', false]]);
    expect(createProject('image', (n) => `Lớp ${n}`).classes.some((c) => c.background)).toBe(false);
  });

  it('cannot be deleted or disabled, but can be renamed', () => {
    const id = p.classes[0].id;
    expect(removeClass(p, id).project).toBe(p);
    expect(setEnabled(p, id, false)).toBe(p);
    expect(toggleEnabled(p, id)).toBe(p);
    expect(renameClass(p, id, 'Phòng yên lặng').classes[0].name).toBe('Phòng yên lặng');
  });
});
