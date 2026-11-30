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

/** A square frame: a canvas on the main thread, an ImageBitmap in the inference worker (#17). */
export type Frame = HTMLCanvasElement | ImageBitmap;

export type PoseExtractor = {
  /** Square canvas → features + the most confident person, or keypoints null when nobody (clear enough) is in it.
   *  Callers decide: capture and import refuse such a frame (FR-SMP-010); reopening a saved sample keeps it. */
  extract(frame: Frame): Promise<{ embedding: Float32Array; keypoints: Keypoint[] | null }>;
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

  const run = (frame: Frame | tf.Tensor3D) => tf.tidy(() => {
    // Our inputs are square, so the library's padAndResizeTo adds no padding: a plain bilinear resize is identical.
    const pixels = frame instanceof tf.Tensor ? frame : tf.browser.fromPixels(frame);
    const resized = tf.image.resizeBilinear(pixels, [inH, inW]);
    const out = net.baseModel.predict(resized);
    return { ...out, features: tf.concat([out.heatmapScores, out.offsets], 2) };
  });
  try {
    const blank = tf.zeros<tf.Rank.R3>([inH, inW, 3]);
    try { Object.values(run(blank)).forEach((t) => t.dispose()); } finally { blank.dispose(); } // warm-up: compile shaders
  } catch (e) {
    net.dispose();
    throw e;
  }

  return {
    async extract(frame) {
      const t = run(frame);
      try {
        const [embedding, scores, offsets, fwd, bwd] = await Promise.all([
          t.features.data() as Promise<Float32Array>, t.heatmapScores.buffer(), t.offsets.buffer(), t.displacementFwd.buffer(), t.displacementBwd.buffer(),
        ]);
        const { maxDetections, scoreThreshold, nmsRadius } = DECODE;
        const poses = scaleAndFlipPoses(decodeMultiplePoses(scores, offsets, fwd, bwd, POSENET_SETTINGS.outputStride, maxDetections, scoreThreshold, nmsRadius),
          [frame.height, frame.width], [inH, inW], { top: 0, bottom: 0, left: 0, right: 0 }, false);
        const best = bestPose(poses);
        return { embedding, keypoints: best && best.keypoints.map((k) => ({ x: k.position.x, y: k.position.y, score: k.score })) };
      } finally {
        Object.values(t).forEach((x) => x.dispose());
      }
    },
    dispose: () => net.dispose(),
  };
}
