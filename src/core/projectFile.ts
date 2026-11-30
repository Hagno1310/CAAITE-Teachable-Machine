// Project file .tmc (ADR-0004): a zip with manifest.json, the samples as JPEG and the optional trained head.
// Embeddings are never stored — they are recomputed on open. Reading treats the file as untrusted input.
import { strFromU8, strToU8, zipSync } from 'fflate';
import { DEFAULT_SETTINGS, type HeadArtifacts, type TrainingSettings } from './classifier';
import { CLASS_COLORS, type Keypoint } from './project';
import { SPECTROGRAM_SIZE } from './speech';
import { PROJECT_TYPES, type ProjectType } from './projectTypes';
import { validateSettings } from './settings';
import { safeUnzip, ZIP_LIMITS, type ZipLimits } from './zipSafety';

export const SCHEMA_VERSION = 1;
export const FILE_EXT = 'tmc';
/** FR-SMP-006 / NFR-SEC-003 limits, checked on the zip directory before anything is extracted. */
export const LIMITS = ZIP_LIMITS;

/** keypoints: Pose samples (#13), in sample-image pixels. spectrogram: Audio samples (#14), SPECTROGRAM_SIZE floats. */
export type StoredSample = { id: string; jpeg: Uint8Array; keypoints?: Keypoint[]; spectrogram?: Float32Array };
export type StoredClass = { id: string; name: string; color: number; enabled: boolean; background?: boolean; samples: StoredSample[] };
export type StoredModel = { classIds: string[]; stale: boolean; artifacts: HeadArtifacts };
export type ProjectFile = { projectType: ProjectType; settings: TrainingSettings; classes: StoredClass[]; model: StoredModel | null };

export type ReadError = 'corrupt' | 'newer' | 'unsafe' | 'tooLarge';
export type ReadResult = { ok: true; file: ProjectFile } | { ok: false; error: ReadError };

const samplePath = (classId: string, sampleId: string) => `samples/${classId}/${sampleId}.jpg`;
const keypointsPath = (classId: string, sampleId: string) => `samples/${classId}/${sampleId}.json`;
const spectrogramPath = (classId: string, sampleId: string) => `samples/${classId}/${sampleId}.bin`;

export function writeProjectFile(f: ProjectFile, appVersion: string): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    appVersion,
    projectType: f.projectType,
    settings: f.settings,
    classes: f.classes.map((c) => ({ id: c.id, name: c.name, color: c.color, enabled: c.enabled, ...(c.background ? { background: true } : {}), samples: c.samples.map((s) => s.id) })),
    model: f.model && { classIds: f.model.classIds, stale: f.model.stale },
  };
  files['manifest.json'] = strToU8(JSON.stringify(manifest));
  for (const c of f.classes) for (const s of c.samples) {
    files[samplePath(c.id, s.id)] = s.jpeg;
    // Pose (#13, ADR-0004): the person next to its image, flat [x, y, score] × 17. Older readers ignore the file.
    // Audio (#14, ADR-0004): the 1-second spectrogram itself, float32 little-endian, so reopening is exact.
    if (s.spectrogram) files[spectrogramPath(c.id, s.id)] = new Uint8Array(s.spectrogram.buffer.slice(s.spectrogram.byteOffset, s.spectrogram.byteOffset + s.spectrogram.byteLength));
    if (s.keypoints) files[keypointsPath(c.id, s.id)] = strToU8(JSON.stringify(s.keypoints.flatMap((k) => [round(k.x, 1), round(k.y, 1), round(k.score, 3)])));
  }
  if (f.model) {
    files['model/model.json'] = strToU8(JSON.stringify({ modelTopology: f.model.artifacts.modelTopology, weightSpecs: f.model.artifacts.weightSpecs }));
    files['model/weights.bin'] = new Uint8Array(f.model.artifacts.weightData);
  }
  // Stored, not deflated: JPEGs don't compress, and deflating them made each autosave a long task (433 ms at
  // 200 samples on desktop, #15 benchmark; NFR-PERF-003).
  return zipSync(files, { level: 0 });
}

export function readProjectFile(bytes: Uint8Array, limits: ZipLimits = LIMITS): ReadResult {
  const zip = safeUnzip(bytes, limits);
  if (!zip.ok) return zip;
  const files = zip.files;
  let raw: unknown;
  try {
    raw = JSON.parse(strFromU8(files['manifest.json']));
  } catch {
    return { ok: false, error: 'corrupt' };
  }
  if (!isObj(raw)) return { ok: false, error: 'corrupt' };
  const version = raw.schemaVersion ?? 0;
  if (typeof version !== 'number') return { ok: false, error: 'corrupt' };
  if (version > SCHEMA_VERSION) return { ok: false, error: 'newer' };
  const m = migrate(raw, version);
  return m ? build(m, files) : { ok: false, error: 'corrupt' };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** FR-PRJ-007: each step lifts a manifest one schema version; returns null when the input is not even that version. */
const MIGRATIONS: Record<number, (m: Obj) => Obj | null> = {
  // v0 (prototype builds): classes had no colour and no enabled flag; settings were not saved.
  0: (m) => {
    if (!Array.isArray(m.classes) || typeof m.projectType !== 'string') return null;
    const type = m.projectType as ProjectType;
    return {
      ...m,
      schemaVersion: 1,
      settings: m.settings ?? DEFAULT_SETTINGS[type] ?? DEFAULT_SETTINGS.image,
      classes: m.classes.map((c, i) => (isObj(c) ? { color: (i % CLASS_COLORS) + 1, enabled: true, ...c } : c)),
      model: m.model ?? null,
    };
  },
};

function migrate(m: Obj, from: number): Obj | null {
  let cur: Obj | null = m;
  for (let v = from; v < SCHEMA_VERSION && cur; v++) cur = MIGRATIONS[v]?.(cur) ?? null;
  return cur;
}

/** Validates a current-schema manifest against the extracted files. */
function build(m: Obj, files: Record<string, Uint8Array>): ReadResult {
  const corrupt: ReadResult = { ok: false, error: 'corrupt' };
  if (!(PROJECT_TYPES as readonly string[]).includes(m.projectType as string) || !Array.isArray(m.classes)) return corrupt;
  const settings = m.settings as TrainingSettings;
  if (!isObj(settings) || !validateSettings(settings).ok) return corrupt;

  const classes: StoredClass[] = [];
  const classIds = new Set<string>();
  for (const c of m.classes) {
    if (!isObj(c) || typeof c.id !== 'string' || typeof c.name !== 'string' || typeof c.enabled !== 'boolean'
      || !Number.isInteger(c.color) || (c.color as number) < 1 || (c.color as number) > CLASS_COLORS || !Array.isArray(c.samples)) return corrupt;
    if (classIds.has(c.id) || new Set(c.samples).size !== c.samples.length) return corrupt; // ids key the UI and every class operation
    classIds.add(c.id);
    const samples: StoredSample[] = [];
    for (const sid of c.samples) {
      const jpeg = typeof sid === 'string' ? files[samplePath(c.id, sid)] : undefined;
      if (!jpeg) return corrupt; // a listed sample is missing
      // Audio samples are their spectrogram (and only Audio samples have one); values must be finite numbers.
      const specFile = files[spectrogramPath(c.id, sid as string)];
      if (!!specFile !== (m.projectType === 'audio')) return corrupt;
      if (specFile) {
        if (specFile.byteLength !== SPECTROGRAM_SIZE * 4) return corrupt;
        const spectrogram = new Float32Array(specFile.buffer.slice(specFile.byteOffset, specFile.byteOffset + specFile.byteLength));
        if (!spectrogram.every(Number.isFinite)) return corrupt;
        samples.push({ id: sid as string, jpeg, spectrogram });
        continue;
      }
      const kpFile = files[keypointsPath(c.id, sid as string)];
      if (!kpFile) { samples.push({ id: sid as string, jpeg }); continue; }
      let flat: unknown;
      try { flat = JSON.parse(strFromU8(kpFile)); } catch { return corrupt; }
      if (!Array.isArray(flat) || flat.length !== 17 * 3 || !flat.every(Number.isFinite)) return corrupt;
      const keypoints = Array.from({ length: 17 }, (_, i) => ({ x: flat[i * 3] as number, y: flat[i * 3 + 1] as number, score: flat[i * 3 + 2] as number }));
      samples.push({ id: sid as string, jpeg, keypoints });
    }
    // FR-CLS-009: background noise exists only in Audio projects, as the first class.
    if (c.background !== undefined && (c.background !== true || m.projectType !== 'audio' || classes.length > 0)) return corrupt;
    if (m.projectType === 'audio' && classes.length === 0 && c.background !== true) return corrupt; // FR-CLS-009: it is mandatory
    classes.push({ id: c.id, name: c.name, color: c.color as number, enabled: c.enabled, ...(c.background ? { background: true } : {}), samples });
  }

  let model: StoredModel | null = null;
  if (m.model) {
    const mm = m.model;
    const json = files['model/model.json'];
    const weights = files['model/weights.bin'];
    if (!isObj(mm) || !Array.isArray(mm.classIds) || typeof mm.stale !== 'boolean' || !json || !weights) return corrupt;
    let topo: Obj;
    try { topo = JSON.parse(strFromU8(json)); } catch { return corrupt; }
    if (!isObj(topo) || !isObj(topo.modelTopology) || !Array.isArray(topo.weightSpecs)) return corrupt;
    // Every output must map to exactly one stored class.
    const ids = mm.classIds as unknown[];
    if (!ids.every((id) => typeof id === 'string' && classIds.has(id)) || new Set(ids).size !== ids.length) return corrupt;
    if (outputUnits(topo.modelTopology) !== ids.length) return corrupt;
    model = {
      classIds: mm.classIds as string[],
      stale: mm.stale,
      artifacts: {
        modelTopology: topo.modelTopology,
        weightSpecs: topo.weightSpecs as HeadArtifacts['weightSpecs'],
        weightData: weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.byteLength) as ArrayBuffer,
      },
    };
  }
  return { ok: true, file: { projectType: m.projectType as ProjectType, settings: { epochs: settings.epochs, batchSize: settings.batchSize, learningRate: settings.learningRate }, classes, model } };
}

/** Units of the head's last layer (Sequential topology as written by tfjs-layers); NaN when it can't be found. */
function outputUnits(topology: Obj): number {
  const layers = isObj(topology.config) ? topology.config.layers : undefined;
  const last = Array.isArray(layers) ? layers.at(-1) : undefined;
  const units = isObj(last) && isObj(last.config) ? last.config.units : undefined;
  return typeof units === 'number' ? units : NaN;
}

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;
