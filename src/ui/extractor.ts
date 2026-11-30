// One interface per project type over its base model, so the workspace adds samples, previews and exports without
// knowing which model runs (Image: MobileNet embeddings; Pose: PoseNet features + the detected person, #13;
// Audio: Speech Commands embeddings of a 1-second spectrogram, #14).
import * as tf from '@tensorflow/tfjs';
import type { TrainedModel } from '../core/classifier';
import { loadImageEmbedder } from '../core/embedder';
import { exportAudioPackage, exportPosePackage, exportTfjsPackage, type ModelPackage } from '../core/export';
import { loadSpeechEmbedder } from '../core/speech';
import { loadPoseExtractor } from '../core/pose';
import type { Keypoint } from '../core/project';
import type { ProjectType } from '../core/projectTypes';

export type Features = {
  embedding: Float32Array;
  /** Pose only: the most confident person, or null when nobody clear enough is in the frame (FR-SMP-010). */
  keypoints?: Keypoint[] | null;
};

export type Extractor = {
  /** Image/Pose: a square canvas. Audio: a spectrogram (SPECTROGRAM_SIZE floats). */
  extract(input: HTMLCanvasElement | Float32Array): Promise<Features>;
  exportPackage(model: TrainedModel, labels: string[]): Promise<ModelPackage>;
  dispose(): void;
};

// Bundled with the app (CON-04).
const MODELS = {
  image: `${import.meta.env.BASE_URL}models/mobilenet_v2_035_224/model.json`,
  pose: `${import.meta.env.BASE_URL}models/posenet_mobilenet_075_stride16/model.json`,
  audio: `${import.meta.env.BASE_URL}models/speech_commands_18w/model.json`,
};

export async function loadExtractor(type: ProjectType): Promise<Extractor> {
  if (type === 'pose') {
    const pose = await loadPoseExtractor(MODELS.pose);
    return { extract: (c) => pose.extract(c as HTMLCanvasElement), exportPackage: exportPosePackage, dispose: () => pose.dispose() };
  }
  if (type === 'audio') {
    const speech = await loadSpeechEmbedder(MODELS.audio);
    return {
      extract: async (spec) => ({ embedding: await speech.embed(spec as Float32Array) }),
      exportPackage: (model, labels) => exportAudioPackage(speech, model, labels),
      dispose: () => speech.dispose(),
    };
  }
  const embedder = await loadImageEmbedder(MODELS.image);
  return {
    async extract(canvas) {
      const pixels = tf.browser.fromPixels(canvas as HTMLCanvasElement);
      try { return { embedding: await embedder.embed(pixels) }; } finally { pixels.dispose(); }
    },
    exportPackage: (model, labels) => exportTfjsPackage(embedder, model, labels),
    dispose: () => embedder.dispose(),
  };
}
