import * as tf from '@tensorflow/tfjs';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { predict, trainClassifier, DEFAULT_SETTINGS } from './classifier';
import { loadImageEmbedder, type Embedder } from './embedder';
import { exportAudioPackage, exportPosePackage, exportTfjsPackage } from './export';
import { loadSpeechEmbedder, normalise, SPECTROGRAM_SIZE, SPEECH } from './speech';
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

describe('exportPosePackage (#13, FR-EXP-002)', () => {
  it('is the head alone on PoseNet features, with the metadata @teachablemachine/pose reads', async () => {
    const dim = 17 * 17 * 51;
    const feat = (c: number) => Float32Array.from({ length: dim }, (_, i) => c + (i % 7) / 100);
    const pc = (id: string, c: number): ClassDef => ({ id, name: id, color: 1, enabled: true, samples: Array.from({ length: 6 }, (_, i) => ({ id: `${id}${i}`, thumb: '', embedding: feat(c) })) });
    const project: Project = { type: 'pose', classes: [pc('up', 0), pc('down', 1)] };
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.pose, epochs: 3 }, { random: seededRandom(2) });
    const pkg = await exportPosePackage(model, ['Giơ tay', 'Hạ tay']);

    const json = JSON.parse(pkg['model.json']);
    const loaded = await tf.loadLayersModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: pkg['weights.bin'] }));
    expect(loaded.inputs[0].shape).toEqual([null, dim]);
    // CustomPoseNet.predict(): tf.tensor([posenetOutput]) straight into the model.
    const probe = feat(0.4);
    const out = tf.tidy(() => loaded.predict(tf.tensor([Array.from(probe)])) as tf.Tensor);
    const lib = Array.from(await out.data());
    out.dispose();
    (await predict(model, probe)).forEach((v, k) => expect(Math.abs(v - lib[k])).toBeLessThan(1e-5));

    const meta = JSON.parse(pkg['metadata.json']);
    expect(meta).toMatchObject({ packageName: '@teachablemachine/pose', labels: ['Giơ tay', 'Hạ tay'], modelName: 'tm-my-pose-model',
      modelSettings: { posenet: { architecture: 'MobileNetV1', outputStride: 16, inputResolution: 257, multiplier: 0.75 } } });
    model.dispose(); loaded.dispose();
   }, 60_000); // trains on 14 739-float features: heavy on the CPU backend
});

describe('exportAudioPackage (#14, FR-EXP-002)', () => {
  const sdir = new URL('../../public/models/speech_commands_18w/', import.meta.url);
  function bundledSpeech(): tf.io.IOHandler {
    const json = JSON.parse(readFileSync(new URL('model.json', sdir), 'utf8'));
    const bytes = Buffer.concat(json.weightsManifest.flatMap((g: { paths: string[] }) => g.paths).map((p: string) => readFileSync(new URL(p, sdir))));
    return tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest.flatMap((g: { weights: tf.io.WeightsManifestEntry[] }) => g.weights), weightData: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  }
  // A tone at frequency bin `bin` over noise: distinct, repeatable spectrograms.
  const tone = (bin: number, seed: number) => {
    const r = seededRandom(seed);
    return Float32Array.from({ length: SPECTROGRAM_SIZE }, (_, i) => (Math.abs((i % SPEECH.bins) - bin) < 3 ? -30 : -90) + r() * 10);
  };

  it('is the truncated Speech Commands base + head, predicting what the app predicts on speech-commands input', async () => {
    const speech = await loadSpeechEmbedder(bundledSpeech());
    const sample = async (id: string, bin: number, i: number) => ({ id: `${id}${i}`, thumb: '', embedding: await speech.embed(tone(bin, i)) });
    const ac = async (id: string, bin: number, n: number, background = false): Promise<ClassDef> => ({
      id, name: id, color: 1, enabled: true, ...(background ? { background } : {}), samples: await Promise.all(Array.from({ length: n }, (_, i) => sample(id, bin, i))),
    });
    const project: Project = { type: 'audio', classes: [await ac('noise', 200, 20, true), await ac('clap', 40, 8)] };
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.audio, epochs: 5 }, { random: seededRandom(3) });
    expect(model.head.layers).toHaveLength(1); // speech-commands transfer head: one softmax Dense

    const pkg = await exportAudioPackage(speech, model, ['Tiếng ồn nền', 'Vỗ tay']);
    const json = JSON.parse(pkg['model.json']);
    const loaded = await tf.loadLayersModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: pkg['weights.bin'] }));
    expect(loaded.inputs[0].shape).toEqual([null, SPEECH.frames, SPEECH.bins, 1]);
    for (const probe of [tone(40, 99), tone(200, 98), tone(120, 97)]) {
      const app = await predict(model, await speech.embed(probe));
      // speech-commands listen(): normalize(spectrogram), then model.predict.
      const out = tf.tidy(() => loaded.predict(normalise(tf.tensor4d(probe, [1, SPEECH.frames, SPEECH.bins, 1]))) as tf.Tensor);
      const lib = Array.from(await out.data());
      out.dispose();
      app.forEach((v, k) => expect(Math.abs(v - lib[k])).toBeLessThan(1e-5));
    }
    expect(JSON.parse(pkg['metadata.json'])).toMatchObject({ tfjsSpeechCommandsVersion: '0.4.0', wordLabels: ['Tiếng ồn nền', 'Vỗ tay'], modelName: 'tm-my-audio-model' });
    model.dispose(); loaded.dispose(); speech.dispose();
  }, 120_000);
});
