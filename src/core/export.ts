// FR-EXP-001/002: TensorFlow.js model package in Teachable Machine's own format — one layers model
// (truncated MobileNet + pooling + classifier head) plus metadata.json — loadable by @teachablemachine/image.
import * as tf from '@tensorflow/tfjs';
import type { TrainedModel } from './classifier';
import type { Embedder } from './embedder';
import { INPUT_SIZE } from './image';

export type ModelPackage = { 'model.json': string; 'weights.bin': ArrayBuffer; 'metadata.json': string };

/** Teachable Machine metadata fields the official loader reads (labels, imageSize) plus its provenance fields. */
const TM_PACKAGE = { packageName: '@teachablemachine/image', packageVersion: '0.8.5', tmVersion: '2.4.10' };

// Stacking applies the live head to a new input; do it once per trained model, not once per export.
const stacked = new WeakMap<TrainedModel, tf.Sequential>();

export async function exportTfjsPackage(embedder: Embedder, model: TrainedModel, labels: string[]): Promise<ModelPackage> {
  // Layers are shared with the live models: do not dispose `combined`.
  let combined = stacked.get(model);
  if (!combined) stacked.set(model, (combined = tf.sequential({ layers: [embedder.base, model.head] })));
  let artifacts: tf.io.ModelArtifacts | undefined;
  await combined.save(tf.io.withSaveHandler(async (a) => {
    artifacts = a;
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
  }));
  if (!artifacts?.weightSpecs || !artifacts.weightData) throw new Error('model serialisation produced no weights');

  const weightData = artifacts.weightData;
  const weights = weightData instanceof ArrayBuffer ? weightData : concat(weightData);

  return {
    'model.json': JSON.stringify({
      modelTopology: artifacts.modelTopology,
      format: 'layers-model',
      generatedBy: `TensorFlow.js tfjs-layers v${tf.version.tfjs}`,
      convertedBy: null,
      weightsManifest: [{ paths: ['weights.bin'], weights: artifacts.weightSpecs }],
    }),
    'weights.bin': weights,
    'metadata.json': JSON.stringify({
      tfjsVersion: tf.version.tfjs,
      ...TM_PACKAGE,
      timeStamp: new Date().toISOString(),
      userMetadata: {},
      modelName: 'tm-my-image-model',
      labels,
      imageSize: INPUT_SIZE,
    }),
  };
}

function concat(parts: ArrayBuffer[]): ArrayBuffer {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
  let o = 0;
  for (const p of parts) { out.set(new Uint8Array(p), o); o += p.byteLength; }
  return out.buffer;
}
