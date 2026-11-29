// Base model for Pose projects (#13, ADR-0003): PoseNet MobileNetV1 0.75 / 257 / stride 16, bundled locally (CON-04).
// The feature vector is exactly what @teachablemachine/pose feeds its head: heatmapScores ++ offsets (17×17×51 floats),
// so an exported head runs in the official library (FR-EXP-002).
import * as tf from '@tensorflow/tfjs';
import { decodeMultiplePoses, load, scaleAndFlipPoses, type Pose } from '@tensorflow-models/posenet';
import type { Keypoint } from './project';

/** FR-SMP-010: the best person's average keypoint score must reach this. ponytail: one global knob, tune on real classes. */
export const MIN_POSE_SCORE = 0.25;
/** Keypoints below this are not drawn (FR-PRV-005). */
export const MIN_KEYPOINT_SCORE = 0.3;

export type PoseExtractor = {
  /** Square canvas → features + the most confident person, or keypoints null when nobody (clear enough) is in it.
   *  Callers decide: capture and import refuse such a frame (FR-SMP-010); reopening a saved sample keeps it. */
  extract(canvas: HTMLCanvasElement): Promise<{ embedding: Float32Array; keypoints: Keypoint[] | null }>;
  dispose(): void;
};

/** Same settings @teachablemachine/pose fills into metadata.modelSettings (fillConfig). */
export const POSENET_SETTINGS = { architecture: 'MobileNetV1', outputStride: 16, inputResolution: 257, multiplier: 0.75 } as const;

/** Multi-person decoding exactly as @teachablemachine/pose does it (poseOutputsToKeypoints). */
const DECODE = { maxDetections: 3, scoreThreshold: 0.5, nmsRadius: 20 };

/** Picks the person with the highest score; null when there is none or it is below MIN_POSE_SCORE. */
export function bestPose(poses: Pose[]): Pose | null {
  const best = poses.reduce<Pose | null>((b, p) => (!b || p.score > b.score ? p : b), null);
  return best && best.score >= MIN_POSE_SCORE ? best : null;
}

export async function loadPoseExtractor(modelUrl: string): Promise<PoseExtractor> {
  await tf.ready();
  const net = await load({ ...POSENET_SETTINGS, modelUrl });
  const [inH, inW] = net.inputResolution;

  const run = (canvas: HTMLCanvasElement) => tf.tidy(() => {
    // Our inputs are square, so the library's padAndResizeTo adds no padding: a plain bilinear resize is identical.
    const resized = tf.image.resizeBilinear(tf.browser.fromPixels(canvas), [inH, inW]);
    const out = net.baseModel.predict(resized);
    return { ...out, features: tf.concat([out.heatmapScores, out.offsets], 2) };
  });
  try {
    const blank = Object.assign(document.createElement('canvas'), { width: inW, height: inH });
    Object.values(run(blank)).forEach((t) => t.dispose()); // warm-up: compile shaders before the first real sample
  } catch (e) {
    net.dispose();
    throw e;
  }

  return {
    async extract(canvas) {
      const t = run(canvas);
      try {
        const [embedding, scores, offsets, fwd, bwd] = await Promise.all([
          t.features.data() as Promise<Float32Array>, t.heatmapScores.buffer(), t.offsets.buffer(), t.displacementFwd.buffer(), t.displacementBwd.buffer(),
        ]);
        const { maxDetections, scoreThreshold, nmsRadius } = DECODE;
        const poses = scaleAndFlipPoses(decodeMultiplePoses(scores, offsets, fwd, bwd, POSENET_SETTINGS.outputStride, maxDetections, scoreThreshold, nmsRadius),
          [canvas.height, canvas.width], [inH, inW], { top: 0, bottom: 0, left: 0, right: 0 }, false);
        const best = bestPose(poses);
        return { embedding, keypoints: best && best.keypoints.map((k) => ({ x: k.position.x, y: k.position.y, score: k.score })) };
      } finally {
        Object.values(t).forEach((x) => x.dispose());
      }
    },
    dispose: () => net.dispose(),
  };
}
