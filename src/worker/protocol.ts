// Messages between the UI thread and the inference worker (#17).
import type { HeadArtifacts } from '../core/classifier';
import type { ExtractInput, Features } from '../core/extractor';
import type { ModelPackage } from '../core/export';
import type { ProjectType } from '../core/projectTypes';

export type Request = { id: number } & (
  | { op: 'init'; type: ProjectType; modelUrl: string }
  | { op: 'extract'; input: ExtractInput }
  | { op: 'export'; head: HeadArtifacts; classIds: string[]; labels: string[] }
);

export type Response = { id: number } & (
  | { ok: false; error: string }
  | { ok: true; op: 'init'; backend: string }
  | { ok: true; op: 'extract'; features: Features }
  | { ok: true; op: 'export'; pkg: ModelPackage }
);
