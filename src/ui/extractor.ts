// One interface per project type over its base model, so the workspace adds samples, previews and exports without
// knowing which model runs (Image: MobileNet embeddings; Pose: PoseNet features + the detected person, #13).
import * as tf from '@tensorflow/tfjs';
import type { TrainedModel } from '../core/classifier';
import { loadImageEmbedder } from '../core/embedder';
import { exportPosePackage, exportTfjsPackage, type ModelPackage } from '../core/export';
import { loadPoseExtractor } from '../core/pose';
import type { Keypoint } from '../core/project';
import type { ProjectType } from '../core/projectTypes';

export type Features = {
  embedding: Float32Array;
  /** Pose only: the most confident person, or null when nobody clear enough is in the frame (FR-SMP-010). */
  keypoints?: Keypoint[] | null;
};

export type Extractor = {
  extract(canvas: HTMLCanvasElement): Promise<Features>;
  exportPackage(model: TrainedModel, labels: string[]): Promise<ModelPackage>;
  dispose(): void;
};

// Bundled with the app (CON-04).
const MODELS = {
  image: `${import.meta.env.BASE_URL}models/mobilenet_v2_035_224/model.json`,
  pose: `${import.meta.env.BASE_URL}models/posenet_mobilenet_075_stride16/model.json`,
};

export async function loadExtractor(type: ProjectType): Promise<Extractor> {
  if (type === 'pose') {
    const pose = await loadPoseExtractor(MODELS.pose);
    return { extract: (c) => pose.extract(c), exportPackage: exportPosePackage, dispose: () => pose.dispose() };
  }
  const embedder = await loadImageEmbedder(MODELS.image);
  return {
    async extract(canvas) {
      const pixels = tf.browser.fromPixels(canvas);
      try { return { embedding: await embedder.embed(pixels) }; } finally { pixels.dispose(); }
    },
    exportPackage: (model, labels) => exportTfjsPackage(embedder, model, labels),
    dispose: () => embedder.dispose(),
  };
}
