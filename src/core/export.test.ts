import * as tf from '@tensorflow/tfjs';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { predict, trainClassifier, DEFAULT_SETTINGS } from './classifier';
import { loadImageEmbedder, type Embedder } from './embedder';
import { exportTfjsPackage } from './export';
import type { ClassDef, Project } from './project';
import { seededRandom } from './training';

// The real bundled MobileNet, read from disk (Node has no file:// fetch for TF.js).
const dir = new URL('../../public/models/mobilenet_v2_035_224/', import.meta.url);
function bundledMobileNet(): tf.io.IOHandler {
  const json = JSON.parse(readFileSync(new URL('model.json', dir), 'utf8'));
  const bytes = Buffer.concat(json.weightsManifest.flatMap((g: { paths: string[] }) => g.paths).map((p: string) => readFileSync(new URL(p, dir))));
  const weightData = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  return tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest.flatMap((g: { weights: tf.io.WeightsManifestEntry[] }) => g.weights), weightData });
}

const rng = seededRandom(9);
const near = (c: number) => Float32Array.from({ length: 1280 }, () => Math.max(0, c + (rng() - 0.5)));
const cls = (id: string, name: string, c: number): ClassDef => ({
  id, name, color: 1, enabled: true, samples: Array.from({ length: 12 }, (_, i) => ({ id: `${id}${i}`, thumb: '', embedding: near(c) })),
});

let embedder: Embedder;
beforeAll(async () => {
  await tf.setBackend('cpu');
  embedder = await loadImageEmbedder(bundledMobileNet());
}, 60_000);

describe('exportTfjsPackage (FR-EXP-001/002)', () => {
  it('re-loads as one model that predicts exactly what the app predicts, on Teachable Machine preprocessing', async () => {
    const project: Project = { type: 'image', classes: [cls('a', 'Mèo', 0.2), cls('b', 'Chó', 1.2)] };
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 5 }, { random: seededRandom(1) });
    const pkg = await exportTfjsPackage(embedder, model, ['Mèo', 'Chó']);

    const json = JSON.parse(pkg['model.json']);
    expect(json.format).toBe('layers-model');
    expect(json.weightsManifest).toEqual([{ paths: ['weights.bin'], weights: expect.any(Array) }]);
    const loaded = await tf.loadLayersModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: pkg['weights.bin'] }));

    for (let i = 0; i < 3; i++) {
      const pixels = tf.tidy(() => tf.randomUniform([224, 224, 3], 0, 255, 'int32')) as tf.Tensor3D;
      const app = await predict(model, await embedder.embed(pixels));
      // @teachablemachine/image capture(): x / 127 - 1, batch of one.
      const tm = tf.tidy(() => loaded.predict(pixels.toFloat().div(127).sub(1).expandDims(0)) as tf.Tensor);
      const tmValues = Array.from(await tm.data());
      tm.dispose(); pixels.dispose();
      tmValues.forEach((v, k) => expect(Math.abs(v - app[k])).toBeLessThan(1e-4));
    }
    loaded.dispose();
    model.dispose();
  }, 120_000);

  it('writes Teachable Machine metadata with labels in class order', async () => {
    const project: Project = { type: 'image', classes: [cls('a', 'Lớp A', 0.2), cls('b', 'Lớp B', 1.2)] };
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 1 }, { random: seededRandom(1) });
    const meta = JSON.parse((await exportTfjsPackage(embedder, model, ['Lớp A', 'Lớp B']))['metadata.json']);
    expect(meta).toMatchObject({ labels: ['Lớp A', 'Lớp B'], imageSize: 224, packageName: '@teachablemachine/image', modelName: 'tm-my-image-model' });
    expect(typeof meta.tfjsVersion).toBe('string');
    expect(typeof meta.timeStamp).toBe('string');
    model.dispose();
  }, 60_000);
});
