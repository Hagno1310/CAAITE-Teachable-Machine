// Bridges the in-memory project (thumbnails as data URLs, embeddings) and the .tmc file (JPEG bytes, no embeddings).
import * as tf from '@tensorflow/tfjs';
import { loadHead, serializeHead, type TrainedModel, type TrainingSettings } from '../core/classifier';
import { INPUT_SIZE } from '../core/image';
import type { Project } from '../core/project';
import { FILE_EXT, readProjectFile, type ProjectFile, type StoredClass } from '../core/projectFile';
import type { ModelStatus } from '../core/training';
import type { Features } from './extractor';
import { openFile, type SaveTarget } from '../platform/files';

/** A project file that was just read, waiting to be opened in a workspace. */
/**
 * `recoveredFrom`: the autosave record it was restored from. The project starts with unsaved changes (FR-REC-002) and
 * that record is only removed once this workspace has loaded it and written its own autosave.
 */
export type OpenedProject = { file: ProjectFile; name: string; target?: SaveTarget; recoveredFrom?: string };

// Runs over every sample on each autosave: a plain loop, ~70x faster than Uint8Array.from with a map function (#15).
export const dataUrlToBytes = (url: string) => {
  const s = atob(url.slice(url.indexOf(',') + 1));
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
};
const bytesToDataUrl = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:image/jpeg;base64,${btoa(s)}`;
};

export async function toProjectFile(project: Project, settings: TrainingSettings, model: TrainedModel | null, status: ModelStatus): Promise<ProjectFile> {
  return {
    projectType: project.type,
    settings,
    classes: project.classes.map((c) => ({
      id: c.id, name: c.name, color: c.color, enabled: c.enabled, ...(c.background ? { background: true } : {}),
      samples: c.samples.map((s) => ({ id: s.id, jpeg: dataUrlToBytes(s.thumb), ...(s.keypoints ? { keypoints: s.keypoints } : {}), ...(s.spectrogram ? { spectrogram: s.spectrogram } : {}) })),
    })),
    model: model ? { classIds: model.classIds, stale: status === 'stale', artifacts: await serializeHead(model) } : null,
  };
}

/** Decodes the stored JPEGs and recomputes every embedding (ADR-0004), reporting progress per sample. */
export async function fromProjectFile(
  file: ProjectFile,
  extract: (input: HTMLCanvasElement | Float32Array) => Promise<Features>,
  onProgress: (done: number, total: number) => void,
  isCancelled: () => boolean,
): Promise<{ project: Project; model: TrainedModel | null } | null> {
  const total = file.classes.reduce((n, c) => n + c.samples.length, 0);
  let done = 0;
  onProgress(0, total);
  const classes: Project['classes'] = [];
  for (const c of file.classes as StoredClass[]) {
    const samples: Project['classes'][number]['samples'] = [];
    for (const s of c.samples) {
      if (isCancelled()) return null;
      if (s.spectrogram) { // Audio: the stored spectrogram is the input; the JPEG is only its picture
        samples.push({ id: s.id, thumb: bytesToDataUrl(s.jpeg), embedding: (await extract(s.spectrogram)).embedding, spectrogram: s.spectrogram });
        onProgress(++done, total);
        await tf.nextFrame();
        continue;
      }
      const bitmap = await createImageBitmap(new Blob([s.jpeg as BlobPart], { type: 'image/jpeg' }));
      const canvas = Object.assign(document.createElement('canvas'), { width: INPUT_SIZE, height: INPUT_SIZE });
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, INPUT_SIZE, INPUT_SIZE);
      bitmap.close();
      const { embedding, keypoints } = await extract(canvas);
      // Pose: a saved sample always stays; its saved person stands in when it is not found again (#13).
      const person = keypoints ?? s.keypoints;
      samples.push({ id: s.id, thumb: bytesToDataUrl(s.jpeg), embedding, ...(person ? { keypoints: person } : {}) });
      onProgress(++done, total);
      await tf.nextFrame();
    }
    classes.push({ id: c.id, name: c.name, color: c.color, enabled: c.enabled, ...(c.background ? { background: true } : {}), samples });
  }
  const model = file.model ? await loadHead(file.model.artifacts, file.model.classIds) : null;
  return { project: { type: file.projectType, classes }, model };
}

/** Asks for a .tmc file and reads it. Returns null when the user cancelled, or the reason it can't be opened. */
export async function pickProject(
  messages: { fileType: string; corrupt: string; newer: string; unsafe: string; tooLarge: string; unsupported: string },
  enabledTypes: readonly string[],
): Promise<{ opened: OpenedProject } | { error: string } | null> {
  const picked = await openFile(FILE_EXT, messages.fileType);
  if (!picked) return null;
  let r: ReturnType<typeof readProjectFile>;
  try { r = readProjectFile(new Uint8Array(await picked.file.arrayBuffer())); } catch { return { error: messages.corrupt }; }
  if (!r.ok) return { error: messages[r.error] };
  if (!enabledTypes.includes(r.file.projectType)) return { error: messages.unsupported };
  const name = picked.file.name.replace(/\.tmc$/i, '');
  return { opened: { file: r.file, name, target: picked.handle ? { name: picked.file.name, handle: picked.handle } : undefined } };
}
