// Class and sample operations (GLOSSARY: Class, Sample). Pure functions over Project.
import { CLASS_COLORS, newClass, type ClassDef, type Project, type Sample } from './project';

export const MAX_CLASS_NAME = 50;

const key = (name: string) => name.normalize('NFC').toLocaleLowerCase('vi');

export type NameCheck = { kind: 'ok'; name: string } | { kind: 'unchanged' } | { kind: 'duplicate' };

/** FR-CLS-002/003: trimmed, NFC, ≤ 50 characters; empty keeps the old name; unique ignoring case. */
export function checkClassName(input: string, classes: readonly ClassDef[], selfId: string): NameCheck {
  const name = [...input.normalize('NFC').trim()].slice(0, MAX_CLASS_NAME).join('').trim();
  if (!name) return { kind: 'unchanged' };
  return classes.some((c) => c.id !== selfId && key(c.name) === key(name)) ? { kind: 'duplicate' } : { kind: 'ok', name };
}


export const MAX_CLASSES_BEFORE_WARNING = 30;
export const tooManyClasses = (p: Project) => p.classes.length > MAX_CLASSES_BEFORE_WARNING;

const mapClass = (p: Project, id: string, f: (c: ClassDef) => ClassDef): Project => ({ ...p, classes: p.classes.map((c) => (c.id === id ? f(c) : c)) });

/** FR-CLS-001: "Lớp N" with the first free N from count+1, and the first unused colour slot (cycling once all are used). */
export function addClass(p: Project, className: (n: number) => string): Project {
  const taken = new Set(p.classes.map((c) => key(c.name)));
  let n = p.classes.length + 1;
  while (taken.has(key(className(n)))) n++;
  const used = new Set(p.classes.map((c) => c.color));
  const free = Array.from({ length: CLASS_COLORS }, (_, i) => i + 1).find((slot) => !used.has(slot));
  return { ...p, classes: [...p.classes, newClass(n, className, free ?? (p.classes.length % CLASS_COLORS) + 1)] };
}

export const renameClass = (p: Project, id: string, name: string) => mapClass(p, id, (c) => ({ ...c, name }));
// FR-CLS-009: the background-noise class stays enabled (and, below, cannot be removed).
export const setEnabled = (p: Project, id: string, enabled: boolean) => (isBackground(p, id) ? p : mapClass(p, id, (c) => ({ ...c, enabled })));
export const toggleEnabled = (p: Project, id: string) => (isBackground(p, id) ? p : mapClass(p, id, (c) => ({ ...c, enabled: !c.enabled })));
const isBackground = (p: Project, id: string) => !!p.classes.find((c) => c.id === id)?.background;
export const clearSamples = (p: Project, id: string) => mapClass(p, id, (c) => ({ ...c, samples: [] }));
export const addSample = (p: Project, id: string, sample: Sample) => mapClass(p, id, (c) => ({ ...c, samples: [...c.samples, sample] }));

export type RemovedClass = { cls: ClassDef; index: number };
export type RemovedSample = { classId: string; sample: Sample; index: number };

export function removeClass(p: Project, id: string): { project: Project; removed: RemovedClass } {
  const index = p.classes.findIndex((c) => c.id === id);
  if (p.classes[index]?.background) return { project: p, removed: { cls: p.classes[index], index } }; // FR-CLS-009
  return { project: { ...p, classes: p.classes.filter((c) => c.id !== id) }, removed: { cls: p.classes[index], index } };
}

/** Undo (FR-CLS-004): back at its old position, whatever else changed meanwhile; renamed "X (2)" if X was taken. */
export function restoreClass(p: Project, { cls, index }: RemovedClass): Project {
  const taken = new Set(p.classes.map((c) => key(c.name)));
  let name = cls.name;
  for (let n = 2; taken.has(key(name)); n++) name = `${cls.name} (${n})`;
  const classes = [...p.classes];
  classes.splice(Math.min(index, classes.length), 0, name === cls.name ? cls : { ...cls, name });
  return { ...p, classes };
}

export function removeSample(p: Project, classId: string, sampleId: string): { project: Project; removed: RemovedSample } {
  const samples = p.classes.find((c) => c.id === classId)?.samples ?? [];
  const index = samples.findIndex((s) => s.id === sampleId);
  return {
    project: mapClass(p, classId, (c) => ({ ...c, samples: c.samples.filter((s) => s.id !== sampleId) })),
    removed: { classId, sample: samples[index], index },
  };
}

/** Undo (FR-SMP-007); a no-op when the class itself was deleted meanwhile. */
export function restoreSample(p: Project, { classId, sample, index }: RemovedSample): Project {
  if (!p.classes.some((c) => c.id === classId)) return p;
  return mapClass(p, classId, (c) => {
    const samples = [...c.samples];
    samples.splice(Math.min(index, samples.length), 0, sample);
    return { ...c, samples };
  });
}
