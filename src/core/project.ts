// Domain model (GLOSSARY: Project, Class, Sample). Plain immutable data; UI holds it in a reducer.
import type { ProjectType } from './projectTypes';

/** One PoseNet keypoint in sample-image pixels; a pose is 17 of them in PoseNet part order (#13). */
export type Keypoint = { x: number; y: number; score: number };

export type Sample = {
  id: string;
  /** Opaque display handle (e.g. object URL of the 224px crop); core never reads it. */
  thumb: string;
  /** Embedding from the base model, computed when the sample is added (FR-SMP-008). */
  embedding: Float32Array;
  /** Pose samples: the detected person (FR-PRV-005), kept in the .tmc. */
  keypoints?: Keypoint[];
  /** Audio samples: the 1-second spectrogram (43 × 232 dB), kept in the .tmc and sample packs. */
  spectrogram?: Float32Array;
};

export type ClassDef = {
  id: string;
  name: string;
  /** Class palette slot 1..8 (DESIGN.md --class-N), cycling. */
  color: number;
  enabled: boolean;
  samples: Sample[];
  /** Audio: the background-noise class — always first, cannot be deleted or disabled (FR-CLS-009). */
  background?: boolean;
};

export type Project = { type: ProjectType; classes: ClassDef[] };

export const CLASS_COLORS = 8;
export const newId = () => crypto.randomUUID();

/** FR-PRJ-002: Image/Pose start with "Lớp 1", "Lớp 2"; Audio with background noise, then "Lớp 2". */
export function createProject(type: ProjectType, className: (n: number) => string, backgroundName = 'Background Noise'): Project {
  if (type === 'audio') return { type, classes: [{ ...newClass(1, () => backgroundName), background: true }, newClass(2, className)] };
  return { type, classes: [1, 2].map((n) => newClass(n, className)) };
}

export function newClass(n: number, className: (n: number) => string, color = ((n - 1) % CLASS_COLORS) + 1): ClassDef {
  return { id: newId(), name: className(n), color, enabled: true, samples: [] };
}
