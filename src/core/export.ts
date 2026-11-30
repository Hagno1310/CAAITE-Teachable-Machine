// FR-EXP-001/002: TensorFlow.js model package in Teachable Machine's own format — model.json + weights.bin +
// metadata.json — loadable by @teachablemachine/image (MobileNet + head in one model) or /pose (the head alone).
import * as tf from '@tensorflow/tfjs';
import type { TrainedModel } from './classifier';
import type { Embedder } from './embedder';
import { INPUT_SIZE } from './image';
import { POSENET_SETTINGS } from './pose';
import type { SpeechEmbedder } from './speech';

export type ModelPackage = { 'model.json': string; 'weights.bin': ArrayBuffer; 'metadata.json': string };

/** Teachable Machine metadata fields the official loader reads (labels, imageSize) plus its provenance fields. */
const TM_PACKAGE = { packageName: '@teachablemachine/image', packageVersion: '0.8.5', tmVersion: '2.4.10' };

// Stacking applies the live head to a new input; do it once per trained model, not once per export.
const stacked = new WeakMap<TrainedModel, tf.Sequential>();

export async function exportTfjsPackage(embedder: Embedder, model: TrainedModel, labels: string[]): Promise<ModelPackage> {
  // Layers are shared with the live models: do not dispose `combined`.
  let combined = stacked.get(model);
  if (!combined) stacked.set(model, (combined = tf.sequential({ layers: [embedder.base, model.head] })));
  return { ...(await layersFiles(combined)), 'metadata.json': metadata(TM_PACKAGE, 'tm-my-image-model', labels, { imageSize: INPUT_SIZE }) };
}

/** Pose (#13): @teachablemachine/pose runs PoseNet itself (settings from metadata.modelSettings) and feeds its
 *  heatmaps ++ offsets straight into model.json, so the package is the head alone. */
export async function exportPosePackage(model: TrainedModel, labels: string[]): Promise<ModelPackage> {
  return { ...(await layersFiles(model.head)), 'metadata.json': metadata(TM_POSE_PACKAGE, 'tm-my-pose-model', labels, { modelSettings: { posenet: POSENET_SETTINGS } }) };
}

type KerasLayer = { class_name: string; config: { name: string; units?: number } & Record<string, unknown> };

const TM_POSE_PACKAGE = { packageName: '@teachablemachine/pose', packageVersion: '0.8.6', tmVersion: '2.4.10' };

/** Audio (#14): one model, truncated Speech Commands base + head, for speechCommands.create('BROWSER_FFT', undefined,
 *  model.json, metadata.json) of @tensorflow-models/speech-commands 0.4.0 — it reads only `wordLabels`. */
export async function exportAudioPackage(speech: SpeechEmbedder, model: TrainedModel, labels: string[]): Promise<ModelPackage> {
  // Built from the bundled file, not by reading 5.8 MB of weights back from the GPU (122 s on a POCO M6 Pro):
  // the base's layers up to dense_1 (where speech-commands cuts), then our softmax Dense in place of dense_2.
  const { modelTopology, weightSpecs, weightData } = speech.artifacts;
  const topology = structuredClone(modelTopology) as { model_config: { config: { layers?: KerasLayer[] } | KerasLayer[] } };
  const cfg = topology.model_config.config;
  const layers = Array.isArray(cfg) ? cfg : cfg.layers!;
  const cut = layers.findIndex((l) => l.config.name === 'dense_1') + 1;
  const last = layers[layers.length - 1];
  const kept = [...layers.slice(0, cut), { ...last, config: { ...last.config, name: 'NewHeadDense', units: labels.length } }];
  if (Array.isArray(cfg)) topology.model_config.config = kept; else cfg.layers = kept;

  const specs = weightSpecs!.filter((s) => s.name.split('/')[0] !== last.config.name);
  const baseBytes = specs.reduce((n, s) => n + s.shape.reduce((a, b) => a * b, 1) * 4, 0); // all float32
  const data = weightData instanceof ArrayBuffer ? weightData : concat(weightData as ArrayBuffer[]);
  const [kernel, bias] = model.head.layers[0].getWeights();
  const head = [new Float32Array(await kernel.data()), new Float32Array(await bias.data())];
  const out = new Uint8Array(baseBytes + (head[0].byteLength + head[1].byteLength));
  out.set(new Uint8Array(data, 0, baseBytes));
  out.set(new Uint8Array(head[0].buffer), baseBytes);
  out.set(new Uint8Array(head[1].buffer), baseBytes + head[0].byteLength);
  return {
    'model.json': JSON.stringify({
      modelTopology: topology,
      format: 'layers-model',
      generatedBy: `TensorFlow.js tfjs-layers v${tf.version.tfjs}`,
      convertedBy: null,
      weightsManifest: [{ paths: ['weights.bin'], weights: [...specs, { name: 'NewHeadDense/kernel', shape: kernel.shape, dtype: 'float32' }, { name: 'NewHeadDense/bias', shape: bias.shape, dtype: 'float32' }] }],
    }),
    'weights.bin': out.buffer,
    'metadata.json': JSON.stringify({ tfjsSpeechCommandsVersion: '0.4.0', modelName: 'tm-my-audio-model', timeStamp: new Date().toISOString(), wordLabels: labels }),
  };
}

function metadata(pkg: typeof TM_PACKAGE, modelName: string, labels: string[], extra: object): string {
  return JSON.stringify({ tfjsVersion: tf.version.tfjs, ...pkg, timeStamp: new Date().toISOString(), userMetadata: {}, modelName, labels, ...extra });
}

async function layersFiles(m: tf.LayersModel): Promise<Omit<ModelPackage, 'metadata.json'>> {
  let artifacts: tf.io.ModelArtifacts | undefined;
  await m.save(tf.io.withSaveHandler(async (a) => {
    artifacts = a;
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
  }));
  if (!artifacts?.weightSpecs || !artifacts.weightData) throw new Error('model serialisation produced no weights');
  const weightData = artifacts.weightData;
  return {
    'model.json': JSON.stringify({
      modelTopology: artifacts.modelTopology,
      format: 'layers-model',
      generatedBy: `TensorFlow.js tfjs-layers v${tf.version.tfjs}`,
      convertedBy: null,
      weightsManifest: [{ paths: ['weights.bin'], weights: artifacts.weightSpecs }],
    }),
    'weights.bin': weightData instanceof ArrayBuffer ? weightData : concat(weightData),
  };
}

function concat(parts: ArrayBuffer[]): ArrayBuffer {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let o = 0;
  for (const p of parts) { out.set(new Uint8Array(p), o); o += p.byteLength; }
  return out.buffer;
}
