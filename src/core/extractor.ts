// One interface per project type over its base model (Image: MobileNet embeddings; Pose: PoseNet features + the
// detected person, #13; Audio: Speech Commands embeddings of a 1-second spectrogram, #14). DOM-free, so the same code
// runs in the inference worker and, as the fallback, on the main thread (#17).
import * as tf from '@tensorflow/tfjs';
import { loadHead, type HeadArtifacts } from './classifier';
import { loadImageEmbedder } from './embedder';
import { exportAudioPackage, exportPosePackage, exportTfjsPackage, type ModelPackage } from './export';
import { loadPoseExtractor, type Frame } from './pose';
import type { Keypoint } from './project';
import type { ProjectType } from './projectTypes';
import { loadSpeechEmbedder } from './speech';

export type Features = {
  embedding: Float32Array;
  /** Pose only: the most confident person, or null when nobody clear enough is in the frame (FR-SMP-010). */
  keypoints?: Keypoint[] | null;
};

/** Image/Pose: a square frame. Audio: a spectrogram (SPECTROGRAM_SIZE floats). */
export type ExtractInput = Frame | Float32Array;

export type Extractor = {
  extract(input: ExtractInput): Promise<Features>;
  /** The head travels as artifacts, so the export can run wherever the base model lives (worker or main thread). */
  exportPackage(head: HeadArtifacts, classIds: string[], labels: string[]): Promise<ModelPackage>;
  dispose(): void;
};

/** `model`: URL of the bundled model.json, or (Image/Audio, tests) an IOHandler. PoseNet loads from a URL only. */
export async function loadExtractor(type: ProjectType, model: string | tf.io.IOHandler): Promise<Extractor> {
  const withHead = async <T>(head: HeadArtifacts, classIds: string[], run: (m: Awaited<ReturnType<typeof loadHead>>) => Promise<T>) => {
    const model = await loadHead(head, classIds);
    try { return await run(model); } finally {
      // Image export stacks this head into a container with the shared base, so dispose() only drops a reference:
      // free this one-off head's weights explicitly (NFR-REL-002).
      model.dispose();
      model.head.weights.forEach((w) => { try { w.dispose(); } catch { /* already freed */ } });
    }
  };
  if (type === 'pose') {
    const pose = await loadPoseExtractor(model as string);
    return {
      extract: (f) => pose.extract(f as Frame),
      exportPackage: (head, ids, labels) => withHead(head, ids, (m) => exportPosePackage(m, labels)),
      dispose: () => pose.dispose(),
    };
  }
  if (type === 'audio') {
    const speech = await loadSpeechEmbedder(model);
    return {
      extract: async (spec) => ({ embedding: await speech.embed(spec as Float32Array) }),
      exportPackage: (head, ids, labels) => withHead(head, ids, (m) => exportAudioPackage(speech, m, labels)),
      dispose: () => speech.dispose(),
    };
  }
  const embedder = await loadImageEmbedder(model);
  return {
    async extract(frame) {
      const pixels = tf.browser.fromPixels(frame as Frame);
      try { return { embedding: await embedder.embed(pixels) }; } finally { pixels.dispose(); }
    },
    exportPackage: (head, ids, labels) => withHead(head, ids, (m) => exportTfjsPackage(embedder, m, labels)),
    dispose: () => embedder.dispose(),
  };
}
