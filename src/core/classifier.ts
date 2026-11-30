// Classifier head trained on base-model embeddings (ADR-0003: same head shape as Teachable Machine).
import * as tf from '@tensorflow/tfjs';
import type { Project } from './project';
import type { ProjectType } from './projectTypes';
import { confusionMatrix, perClassAccuracy } from './evaluation';
import { splitTrainTest } from './training';

export type TrainingSettings = { epochs: number; batchSize: number; learningRate: number };

/** Teachable Machine defaults (RESEARCH §2.2). */
export const DEFAULT_SETTINGS: Record<ProjectType, TrainingSettings> = {
  image: { epochs: 50, batchSize: 16, learningRate: 0.001 },
  pose: { epochs: 50, batchSize: 16, learningRate: 0.0001 },
  audio: { epochs: 50, batchSize: 16, learningRate: 0.001 },
};

export type EpochLogs = { loss: number; acc: number; valLoss?: number; valAcc?: number };

/** "Under the hood" (FR-TRN-012): per-epoch curves and an evaluation on the held-out test split. */
export type TrainingReport = { history: EpochLogs[]; confusion: number[][]; perClass: (number | null)[] };

export type TrainedModel = {
  /** Enabled class ids, in output order. */
  classIds: string[];
  head: tf.LayersModel;
  /** Absent for a model loaded from a project file (the report is not saved). */
  report?: TrainingReport;
  dispose(): void;
};

type Options = { random: () => number; onEpoch?: (epoch: number, logs: EpochLogs) => void; /** Stop (FR-TRN-006): rejects with AbortError. */ signal?: AbortSignal };

export async function trainClassifier(project: Project, settings: TrainingSettings, { random, onEpoch, signal }: Options): Promise<TrainedModel> {
  signal?.throwIfAborted();
  const classes = project.classes.filter((c) => c.enabled);
  const dim = classes[0].samples[0].embedding.length;

  const train: [Float32Array, number][] = [];
  const test: [Float32Array, number][] = [];
  classes.forEach((c, label) => {
    const split = splitTrainTest(c.samples, random);
    split.train.forEach((s) => train.push([s.embedding, label]));
    split.test.forEach((s) => test.push([s.embedding, label]));
  });

  const toTensors = (rows: [Float32Array, number][]) => tf.tidy(() => [
    tf.tensor2d(flatten(rows.map(([e]) => e), dim), [rows.length, dim]),
    tf.oneHot(tf.tensor1d(rows.map(([, l]) => l), 'int32'), classes.length).toFloat(),
  ] as const);

  // Image/Pose: Teachable Machine's dense(100) + softmax. Audio: speech-commands' transfer head, one softmax Dense.
  const head = tf.sequential({
    layers: project.type === 'audio'
      ? [tf.layers.dense({ inputShape: [dim], units: classes.length, activation: 'softmax' })]
      : [
        tf.layers.dense({ inputShape: [dim], units: 100, activation: 'relu', kernelInitializer: 'varianceScaling', useBias: true }),
        tf.layers.dense({ units: classes.length, activation: 'softmax', kernelInitializer: 'varianceScaling', useBias: false }),
      ],
  });
  const optimizer = tf.train.adam(settings.learningRate);
  head.compile({ optimizer, loss: 'categoricalCrossentropy', metrics: ['accuracy'] });

  // fit() checks stopTraining after every batch; a listener avoids an onBatchEnd callback, which would force a
  // GPU→CPU readback of the batch logs each time.
  const stop = () => { head.stopTraining = true; };
  signal?.addEventListener('abort', stop);
  const [xs, ys] = toTensors(train);
  const val = test.length ? toTensors(test) : null;
  const history: EpochLogs[] = [];
  let predicted: number[] = [];
  try {
    await head.fit(xs, ys, {
      epochs: settings.epochs,
      batchSize: Math.min(settings.batchSize, train.length),
      shuffle: true,
      validationData: val ? [val[0], val[1]] : undefined,
      callbacks: {
        onEpochEnd: async (epoch, logs = {}) => {
          const entry = { loss: logs.loss, acc: logs.acc, valLoss: logs.val_loss, valAcc: logs.val_acc };
          history.push(entry);
          onEpoch?.(epoch + 1, entry);
          await tf.nextFrame(); // keep the UI responsive between epochs
        },
      },
    });
    if (val && !signal?.aborted) {
      // The report is extra: if this pass fails (GPU memory), keep the trained model and report what we have.
      try {
        const out = tf.tidy(() => (head.predict(val[0]) as tf.Tensor).argMax(-1));
        try { predicted = Array.from(await out.data()); } finally { out.dispose(); }
      } catch {
        predicted = [];
      }
    }
  } catch (e) {
    head.dispose();
    throw e;
  } finally {
    xs.dispose(); ys.dispose(); val?.[0].dispose(); val?.[1].dispose();
    optimizer.dispose(); // Adam's moment variables are not freed by model.dispose() (spike #1)
    signal?.removeEventListener('abort', stop);
  }
  if (signal?.aborted) {
    head.dispose(); // a partly trained head is discarded; the caller keeps its previous model
    throw new DOMException('Training stopped', 'AbortError');
  }

  const confusion = predicted.length ? confusionMatrix(test.map(([, l]) => l), predicted, classes.length) : confusionMatrix([], [], classes.length);
  return {
    classIds: classes.map((c) => c.id),
    head,
    report: { history, confusion, perClass: perClassAccuracy(confusion) },
    dispose: () => head.dispose(),
  };
}

/**
 * Confidence per class (FR-PRV-002), in `model.classIds` order. Async readback: `dataSync()` would block the
 * main thread on the GPU every prediction and drop a UI frame each time (NFR-MOT-004).
 */
export async function predict(model: TrainedModel, embedding: Float32Array): Promise<number[]> {
  const out = tf.tidy(() => model.head.predict(tf.tensor2d(embedding, [1, embedding.length])) as tf.Tensor);
  try { return Array.from(await out.data()); } finally { out.dispose(); }
}

/** Serialisable head weights + topology (stored in .tmc, ADR-0004). */
export type HeadArtifacts = { modelTopology: object; weightSpecs: tf.io.WeightsManifestEntry[]; weightData: ArrayBuffer };

export async function serializeHead(model: TrainedModel): Promise<HeadArtifacts> {
  let out: HeadArtifacts | undefined;
  await model.head.save(tf.io.withSaveHandler(async (a) => {
    const data = a.weightData;
    const weightData = data instanceof ArrayBuffer ? data : await new Blob(data as ArrayBuffer[]).arrayBuffer();
    out = { modelTopology: a.modelTopology as object, weightSpecs: a.weightSpecs ?? [], weightData };
    return { modelArtifactsInfo: { dateSaved: new Date(), modelTopologyType: 'JSON' } };
  }));
  return out!;
}

export async function loadHead(artifacts: HeadArtifacts, classIds: string[]): Promise<TrainedModel> {
  const head = await tf.loadLayersModel(tf.io.fromMemory(artifacts));
  return { classIds, head, dispose: () => head.dispose() };
}

/** One flat buffer: Pose features are 14 739 floats per sample, so no per-row JS arrays. */
function flatten(rows: Float32Array[], dim: number): Float32Array {
  const out = new Float32Array(rows.length * dim);
  for (let i = 0; i < rows.length; i++) out.set(rows[i], i * dim);
  return out;
}
