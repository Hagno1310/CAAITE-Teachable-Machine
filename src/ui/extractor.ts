// The open project's base model, behind one interface (#17, ADR-0006): in the inference worker when the browser can
// run WebGL there (OffscreenCanvas), otherwise on the main thread as before. Callers never know which.
import { serializeHead, type TrainedModel } from '../core/classifier';
import { loadExtractor as loadOnMainThread, type Features } from '../core/extractor';
import type { ModelPackage } from '../core/export';
import type { ProjectType } from '../core/projectTypes';
import type { Request, Response } from '../worker/protocol';

export type { Features } from '../core/extractor';

export type Extractor = {
  extract(input: HTMLCanvasElement | Float32Array): Promise<Features>;
  exportPackage(model: TrainedModel, labels: string[]): Promise<ModelPackage>;
  dispose(): void;
  /** Where inference runs — shown to tests and measurements as <html data-inference>. */
  where: 'worker' | 'main';
};

// Bundled with the app (CON-04). Absolute, so the worker (another base URL) fetches the same files.
const FOLDER: Record<ProjectType, string> = { image: 'mobilenet_v2_035_224', pose: 'posenet_mobilenet_075_stride16', audio: 'speech_commands_18w' };
const modelUrl = (type: ProjectType) => new URL(`${import.meta.env.BASE_URL}models/${FOLDER[type]}/model.json`, document.baseURI).href;

/** `inWorker: false` keeps the base on the main thread — after FR-TRN-008 moved TF.js there to WASM. */
export async function loadExtractor(type: ProjectType, { inWorker = true } = {}): Promise<Extractor> {
  const e = (inWorker ? await loadInWorker(type).catch(() => null) : null) ?? (await loadInPage(type));
  document.documentElement.dataset.inference = e.where;
  return e;
}

async function loadInPage(type: ProjectType): Promise<Extractor> {
  const core = await loadOnMainThread(type, modelUrl(type));
  return {
    extract: (input) => core.extract(input),
    exportPackage: async (model, labels) => core.exportPackage(await serializeHead(model), model.classIds, labels),
    dispose: () => core.dispose(),
    where: 'main',
  };
}

/** Rejects (and the caller falls back) when workers, OffscreenCanvas or WebGL-in-a-worker are unavailable. */
async function loadInWorker(type: ProjectType): Promise<Extractor> {
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('no worker');
  const worker = new Worker(new URL('../worker/inference.worker.ts', import.meta.url), { type: 'module' });
  let next = 0;
  const pending = new Map<number, { resolve: (r: Response) => void; reject: (e: Error) => void }>();
  // Once disposed, crashed or unresponsive, the worker is gone for good: every pending and later call rejects
  // (callers already treat a failed extraction as a dropped frame / skipped file). ponytail: no runtime re-fallback
  // to the main thread; reopening the project starts a new worker.
  let dead: Error | null = null;
  const failAll = (e: Error) => {
    dead ??= e;
    pending.forEach((p) => p.reject(e));
    pending.clear();
    worker.terminate();
  };
  worker.onmessage = (ev: MessageEvent<Response>) => {
    const p = pending.get(ev.data.id);
    if (!p) return;
    pending.delete(ev.data.id);
    if (ev.data.ok) p.resolve(ev.data); else p.reject(new Error(ev.data.error));
  };
  worker.onerror = (ev) => failAll(new Error(ev.message || 'inference worker failed'));
  worker.onmessageerror = () => failAll(new Error('inference worker sent an unreadable message'));
  const call = <Op extends Request['op']>(req: Extract<Request, { op: Op }> extends infer Q ? Omit<Q, 'id'> : never, transfer: Transferable[] = []) =>
    new Promise<Extract<Response, { op: Op }>>((resolve, reject) => {
      if (dead) return reject(dead);
      const id = ++next;
      // A GPU context loss or OOM kill can end the worker without an error event: give up instead of hanging.
      const { op } = req as unknown as { op: Op };
      const timer = setTimeout(() => failAll(new Error(`inference worker did not answer (${op})`)), op === 'init' ? 60_000 : 120_000);
      pending.set(id, {
        resolve: (r) => { clearTimeout(timer); (resolve as (r: Response) => void)(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      worker.postMessage({ ...req, id }, transfer);
    });

  await call<'init'>({ op: 'init', type, modelUrl: modelUrl(type) }); // on failure failAll() has terminated it
  return {
    async extract(input) {
      // Frames travel as ImageBitmaps (transferred, no copy); a spectrogram is copied (the caller keeps it).
      if (dead) throw dead;
      const msg = input instanceof Float32Array ? input : await createImageBitmap(input);
      return (await call<'extract'>({ op: 'extract', input: msg }, msg instanceof ImageBitmap ? [msg] : [])).features;
    },
    async exportPackage(model, labels) {
      return (await call<'export'>({ op: 'export', head: await serializeHead(model), classIds: model.classIds, labels })).pkg;
    },
    dispose() { failAll(new Error('disposed')); },
    where: 'worker',
  };
}
