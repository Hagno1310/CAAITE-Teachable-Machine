import * as tf from '@tensorflow/tfjs';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, serializeHead, trainClassifier } from './classifier';
import { loadExtractor, type ExtractInput } from './extractor';
import type { Project } from './project';
import { SPECTROGRAM_SIZE } from './speech';
import { seededRandom } from './training';

// The code the inference worker runs (#17): repeated extraction and exports must not leak tensors (NFR-REL-002).
beforeAll(async () => { await tf.setBackend('cpu'); });

function bundled(folder: string): tf.io.IOHandler {
  const dir = new URL(`../../public/models/${folder}/`, import.meta.url);
  const json = JSON.parse(readFileSync(new URL('model.json', dir), 'utf8'));
  const bytes = Buffer.concat(json.weightsManifest.flatMap((g: { paths: string[] }) => g.paths).map((p: string) => readFileSync(new URL(p, dir))));
  return tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest.flatMap((g: { weights: tf.io.WeightsManifestEntry[] }) => g.weights), weightData: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
}
const rng = seededRandom(5);
// fromPixels takes plain pixel data in Node; in the worker the frame is an ImageBitmap.
const frame = () => ({ width: 224, height: 224, data: Uint8Array.from({ length: 224 * 224 * 4 }, () => Math.floor(rng() * 255)) }) as unknown as ExtractInput;
const spectrogram = () => Float32Array.from({ length: SPECTROGRAM_SIZE }, () => -100 + rng() * 80);

describe.each([
  ['image', 'mobilenet_v2_035_224', frame],
  ['audio', 'speech_commands_18w', spectrogram],
] as const)('%s extractor', (type, folder, input) => {
  it('extracts and exports repeatedly without leaking tensors', async () => {
    const e = await loadExtractor(type, bundled(folder));
    const embeddings: Float32Array[] = [];
    for (let i = 0; i < 3; i++) embeddings.push((await e.extract(input())).embedding);
    const project: Project = { type, classes: [0, 1].map((k) => ({ id: `c${k}`, name: `c${k}`, color: 1, enabled: true, ...(type === 'audio' && k === 0 ? { background: true } : {}),
      samples: Array.from({ length: 4 }, (_, i) => ({ id: `${k}${i}`, thumb: '', embedding: embeddings[(i + k) % 3] })) })) };
    const head = await trainClassifier(project, { ...DEFAULT_SETTINGS[type], epochs: 2 }, { random: seededRandom(1) });
    const artifacts = await serializeHead(head);

    const before = tf.memory().numTensors;
    for (let i = 0; i < 5; i++) await e.extract(input());
    await e.exportPackage(artifacts, head.classIds, ['a', 'b']);
    await e.exportPackage(artifacts, head.classIds, ['a', 'b']);
    expect(tf.memory().numTensors).toBe(before);
    expect((await e.extract(input())).embedding.every(Number.isFinite)).toBe(true); // the shared base still works
    head.dispose(); e.dispose();
  }, 120_000);
});
