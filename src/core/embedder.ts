// Base model for Image projects (ADR-0003): MobileNet v2 α0.35, truncated at `out_relu`, global-average-pooled
// to a 1280-d embedding — the same graph Teachable Machine uses, bundled locally (CON-04).
import * as tf from '@tensorflow/tfjs';
import { INPUT_SIZE } from './image';

export type Embedder = {
  /** pixels: INPUT_SIZE×INPUT_SIZE×3, values 0..255. */
  embed(pixels: tf.Tensor3D): Promise<Float32Array>;
  /** The truncated base (image → embedding) as one model, so export can stack the classifier head on it. */
  base: tf.Sequential;
  dispose(): void;
};

/** Pixel normalisation exactly as @teachablemachine/image `capture()` does it, so exported models agree (FR-EXP-002). */
export const normalise = (pixels: tf.Tensor3D) => pixels.toFloat().div(127).sub(1);

export async function loadImageEmbedder(source: string | tf.io.IOHandler): Promise<Embedder> {
  await tf.ready();
  const mobilenet = await tf.loadLayersModel(source);
  const truncated = tf.model({ inputs: mobilenet.inputs, outputs: mobilenet.getLayer('out_relu').output });
  const base = tf.sequential({ layers: [truncated, tf.layers.globalAveragePooling2d({})] });

  const run = (pixels: tf.Tensor3D) => tf.tidy(() => base.predict(normalise(pixels).expandDims(0)) as tf.Tensor2D);
  const blank = tf.zeros<tf.Rank.R3>([INPUT_SIZE, INPUT_SIZE, 3]);
  run(blank).dispose(); // warm-up: compile shaders before the first real sample
  blank.dispose();

  return {
    async embed(pixels) {
      const out = run(pixels);
      try { return (await out.data()) as Float32Array; } finally { out.dispose(); }
    },
    base,
    dispose: () => mobilenet.dispose(),
  };
}
