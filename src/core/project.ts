// Domain model (GLOSSARY: Project, Class, Sample). Plain immutable data; UI holds it in a reducer.
import type { ProjectType } from './projectTypes';

export type Sample = {
  id: string;
  /** Opaque display handle (e.g. object URL of the 224px crop); core never reads it. */
  thumb: string;
  /** Embedding from the base model, computed when the sample is added (FR-SMP-008). */
  embedding: Float32Array;
};

export type ClassDef = {
  id: string;
  name: string;
  /** Class palette slot 1..8 (DESIGN.md --class-N), cycling. */
  color: number;
  enabled: boolean;
  samples: Sample[];
};

export type Project = { type: ProjectType; classes: ClassDef[] };

export const CLASS_COLORS = 8;
export const newId = () => crypto.randomUUID();

export function createProject(type: ProjectType, className: (n: number) => string): Project {
  return { type, classes: [1, 2].map((n) => newClass(n, className)) };
}

export function newClass(n: number, className: (n: number) => string, color = ((n - 1) % CLASS_COLORS) + 1): ClassDef {
  return { id: newId(), name: className(n), color, enabled: true, samples: [] };
}
