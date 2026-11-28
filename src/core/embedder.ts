// Base model for Image projects (ADR-0003): MobileNet v2 α0.35, truncated at `out_relu`, global-average-pooled
// to a 1280-d embedding — the same graph Teachable Machine uses, bundled locally (CON-04).
import * as tf from '@tensorflow/tfjs';
import { INPUT_SIZE } from './image';

export type Embedder = {
  /** pixels: INPUT_SIZE×INPUT_SIZE×3, values 0..255. */
  embed(pixels: tf.Tensor3D): Promise<Float32Array>;
  dispose(): void;
};

export async function loadImageEmbedder(modelUrl: string): Promise<Embedder> {
  await tf.ready();
  const mobilenet = await tf.loadLayersModel(modelUrl);
  const trunk = tf.model({ inputs: mobilenet.inputs, outputs: mobilenet.getLayer('out_relu').output });
  const pool = tf.layers.globalAveragePooling2d({});

  const run = (pixels: tf.Tensor3D) => tf.tidy(() => {
    const x = pixels.toFloat().sub(127.5).div(127.5).expandDims(0);
    return pool.apply(trunk.predict(x) as tf.Tensor) as tf.Tensor2D;
  });
  const blank = tf.zeros<tf.Rank.R3>([INPUT_SIZE, INPUT_SIZE, 3]);
  run(blank).dispose(); // warm-up: compile shaders before the first real sample
  blank.dispose();

  return {
    async embed(pixels) {
      const out = run(pixels);
      try { return (await out.data()) as Float32Array; } finally { out.dispose(); }
    },
    dispose: () => mobilenet.dispose(),
  };
}
