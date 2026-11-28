import * as tf from '@tensorflow/tfjs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadHead, predict, serializeHead, trainClassifier } from './classifier';
import type { Project } from './project';
import { readProjectFile, SCHEMA_VERSION, writeProjectFile, type ProjectFile } from './projectFile';
import { seededRandom } from './training';

beforeAll(async () => { await tf.setBackend('cpu'); });

const jpeg = (n: number) => Uint8Array.from([0xff, 0xd8, n, 0xff, 0xd9]);
const fileWith = (over: Partial<ProjectFile> = {}): ProjectFile => ({
  projectType: 'image',
  settings: { epochs: 7, batchSize: 32, learningRate: 0.005 },
  classes: [
    { id: 'c1', name: 'Mèo', color: 3, enabled: true, samples: [{ id: 's1', jpeg: jpeg(1) }, { id: 's2', jpeg: jpeg(2) }] },
    { id: 'c2', name: 'Chó', color: 1, enabled: false, samples: [{ id: 's3', jpeg: jpeg(3) }] },
  ],
  model: null,
  ...over,
});

describe('project file round trip (FR-PRJ-003/004, ADR-0004)', () => {
  it('keeps classes, order, names, colours, enabled flags, samples and settings', () => {
    const r = readProjectFile(writeProjectFile(fileWith(), '0.1.0'));
    expect(r).toEqual({ ok: true, file: fileWith() });
  });

  it('stores no embeddings, only the manifest, JPEG samples and the model', () => {
    const names = Object.keys(unzipSync(writeProjectFile(fileWith(), '0.1.0'))).sort();
    expect(names).toEqual(['manifest.json', 'samples/c1/s1.jpg', 'samples/c1/s2.jpg', 'samples/c2/s3.jpg']);
    const manifest = JSON.parse(new TextDecoder().decode(unzipSync(writeProjectFile(fileWith(), '0.1.0'))['manifest.json']));
    expect(manifest.schemaVersion).toBe(SCHEMA_VERSION);
    expect(JSON.stringify(manifest)).not.toMatch(/embedding/i);
  });

  it('keeps the trained model (same predictions) and whether it was stale', async () => {
    const near = (c: number) => Float32Array.from({ length: 6 }, (_, i) => c + i * 0.01);
    const project: Project = { type: 'image', classes: [
      { id: 'c1', name: 'A', color: 1, enabled: true, samples: Array.from({ length: 6 }, (_, i) => ({ id: `a${i}`, thumb: '', embedding: near(0) })) },
      { id: 'c2', name: 'B', color: 2, enabled: true, samples: Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, thumb: '', embedding: near(1) })) },
    ] };
    const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 3 }, { random: seededRandom(1) });
    const stored = { classIds: model.classIds, stale: true, artifacts: await serializeHead(model) };
    const r = readProjectFile(writeProjectFile(fileWith({ model: stored }), '0.1.0'));
    if (!r.ok || !r.file.model) throw new Error('model missing');
    expect(r.file.model.stale).toBe(true);
    expect(r.file.model.classIds).toEqual(['c1', 'c2']);
    const reloaded = await loadHead(r.file.model.artifacts, r.file.model.classIds);
    expect(await predict(reloaded, near(0.5))).toEqual(await predict(model, near(0.5)));
    reloaded.dispose(); model.dispose();
  });
});

const zipOf = (files: Record<string, Uint8Array>) => zipSync(files);
const manifest = (m: object) => strToU8(JSON.stringify(m));

describe('versions and broken files (FR-PRJ-006/007)', () => {
  it('migrates a prototype file without schemaVersion (no colours, no enabled flags) to the current schema', () => {
    const old = zipOf({
      'manifest.json': manifest({ projectType: 'image', classes: [{ id: 'c1', name: 'A', samples: ['s1'] }, { id: 'c2', name: 'B', samples: [] }] }),
      'samples/c1/s1.jpg': jpeg(9),
    });
    expect(readProjectFile(old)).toEqual({ ok: true, file: {
      projectType: 'image',
      settings: DEFAULT_SETTINGS.image,
      classes: [
        { id: 'c1', name: 'A', color: 1, enabled: true, samples: [{ id: 's1', jpeg: jpeg(9) }] },
        { id: 'c2', name: 'B', color: 2, enabled: true, samples: [] },
      ],
      model: null,
    } });
  });

  it('refuses a file written by a newer app', () => {
    expect(readProjectFile(zipOf({ 'manifest.json': manifest({ schemaVersion: SCHEMA_VERSION + 1, projectType: 'image', classes: [] }) })))
      .toEqual({ ok: false, error: 'newer' });
  });

  it('reports a damaged file as corrupt', () => {
    expect(readProjectFile(Uint8Array.from([1, 2, 3, 4]))).toEqual({ ok: false, error: 'corrupt' });
    expect(readProjectFile(zipOf({ 'other.txt': strToU8('x') }))).toEqual({ ok: false, error: 'corrupt' });
    expect(readProjectFile(zipOf({ 'manifest.json': strToU8('{not json') }))).toEqual({ ok: false, error: 'corrupt' });
    expect(readProjectFile(zipOf({ 'manifest.json': manifest({ schemaVersion: 1, projectType: 'image', classes: [{ id: 'c1', name: 'A', color: 1, enabled: true, samples: ['gone'] }] }) })))
      .toEqual({ ok: false, error: 'corrupt' }); // a listed sample is missing
    expect(readProjectFile(zipOf({ 'manifest.json': manifest({ schemaVersion: 1, projectType: 'video', classes: [] }) })))
      .toEqual({ ok: false, error: 'corrupt' });
  });
});

describe('safe unzip (NFR-SEC-003)', () => {
  const ok = { 'manifest.json': manifest({ schemaVersion: 1, projectType: 'image', classes: [] }) };
  it('rejects path traversal and absolute paths before extracting', () => {
    for (const bad of ['../evil.txt', 'samples/../../evil', '/etc/passwd', 'C:/x', 'a\\..\\b']) {
      expect(readProjectFile(zipOf({ ...ok, [bad]: strToU8('x') })), bad).toEqual({ ok: false, error: 'unsafe' });
    }
  });
  it('rejects too many entries or too many (declared) bytes', () => {
    const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`samples/c/${i}.jpg`, jpeg(i)]));
    expect(readProjectFile(zipOf({ ...ok, ...many }), { maxEntries: 10, maxTotalBytes: 1e9 })).toEqual({ ok: false, error: 'tooLarge' });
    expect(readProjectFile(zipOf({ ...ok, 'samples/c/big.jpg': new Uint8Array(5000) }), { maxEntries: 100, maxTotalBytes: 2000 })).toEqual({ ok: false, error: 'tooLarge' });
  });
});

describe('untrusted manifest consistency', () => {
  const v1 = (classes: object[], model: object | null = null, extra: Record<string, Uint8Array> = {}) => zipOf({
    'manifest.json': manifest({ schemaVersion: 1, projectType: 'image', settings: DEFAULT_SETTINGS.image, classes, model }),
    'samples/a/s1.jpg': jpeg(1),
    'samples/b/s1.jpg': jpeg(2),
    ...extra,
  });
  const cls = (id: string, samples: string[] = ['s1']) => ({ id, name: id, color: 1, enabled: true, samples });

  it('rejects duplicate class ids and duplicate sample ids within a class', () => {
    expect(readProjectFile(v1([cls('a'), cls('a')]))).toEqual({ ok: false, error: 'corrupt' });
    expect(readProjectFile(v1([cls('a', ['s1', 's1'])]))).toEqual({ ok: false, error: 'corrupt' });
  });

  it('rejects a model whose class ids are not strings of stored classes, or whose output size differs', async () => {
    const files = unzipSync(writeProjectFile(await withModel(), '0.1.0'));
    const m = JSON.parse(new TextDecoder().decode(files['manifest.json']));
    const repack = (model: object) => zipOf({ ...files, 'manifest.json': manifest({ ...m, model }) });
    expect(readProjectFile(repack({ classIds: [1, 2], stale: false }))).toEqual({ ok: false, error: 'corrupt' });
    expect(readProjectFile(repack({ classIds: ['c1', 'nope'], stale: false }))).toEqual({ ok: false, error: 'corrupt' });
    expect(readProjectFile(repack({ classIds: ['c1'], stale: false }))).toEqual({ ok: false, error: 'corrupt' }); // head has 2 outputs
    expect(readProjectFile(repack({ classIds: ['c1', 'c2'], stale: false })).ok).toBe(true);
  });
});

async function withModel(): Promise<ProjectFile> {
  const project: Project = { type: 'image', classes: ['c1', 'c2'].map((id, k) => ({
    id, name: id, color: 1, enabled: true, samples: Array.from({ length: 4 }, (_, i) => ({ id: `${id}${i}`, thumb: '', embedding: Float32Array.from([k, i]) })),
  })) };
  const model = await trainClassifier(project, { ...DEFAULT_SETTINGS.image, epochs: 1 }, { random: seededRandom(1) });
  const artifacts = await serializeHead(model);
  model.dispose();
  return fileWith({
    classes: [{ id: 'c1', name: 'A', color: 1, enabled: true, samples: [] }, { id: 'c2', name: 'B', color: 2, enabled: true, samples: [] }],
    model: { classIds: ['c1', 'c2'], stale: false, artifacts },
  });
}
