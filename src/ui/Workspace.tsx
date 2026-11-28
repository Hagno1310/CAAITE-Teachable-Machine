import * as tf from '@tensorflow/tfjs';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, predict, trainClassifier, type TrainedModel, type TrainingSettings } from '../core/classifier';
import { exportTfjsPackage } from '../core/export';
import { loadImageEmbedder, type Embedder } from '../core/embedder';
import * as ops from '../core/classes';
import { createProject, newId, type Project } from '../core/project';
import type { ProjectType } from '../core/projectTypes';
import { effectiveBatchSize, trainingSampleCount } from '../core/settings';
import { modelStatus, trainingErrorKind, trainingReadiness } from '../core/training';
import { initBackend, switchToWasm, type Backend } from './backend';
import { ClassCard, type ImportProgress } from './ClassCard';
import { ExportDialog } from './ExportDialog';
import { FlowConnectors } from './FlowConnectors';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { BackIcon, PlusIcon } from './icons';
import { ConfirmDialog, SamplesDrawer } from './Modal';
import { imageFileToCanvas, thumbnail } from './imageInput';
import { PreviewPanel, type ClassMeta } from './PreviewPanel';
import { IconButton, TopBar } from './StartScreen';
import { MAX_TOASTS, Toasts, type ToastState } from './Toast';
import { TrainPanel, type TrainState } from './TrainPanel';

const MOBILENET_URL = `${import.meta.env.BASE_URL}models/mobilenet_v2_035_224/model.json`;

/** Every change is a pure core operation applied to the latest project (concurrent imports/recording stay safe). */
const apply = (p: Project, op: (p: Project) => Project) => op(p);

/** S1 workspace (UI-SPEC §4). */
export function Workspace({ type, onBack }: { type: ProjectType; onBack: () => void }) {
  const { t } = useI18n();
  const className = useCallback((n: number) => fmt(t.workspace.className, { n }), [t]);
  const [project, update] = useReducer(apply, undefined, () => createProject(type, className));
  const [base, setBase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [backend, setBackend] = useState<Backend | null>(null);
  const [settings, setSettings] = useState<TrainingSettings>(DEFAULT_SETTINGS[type]);
  const stopper = useRef<AbortController | null>(null);
  const embedder = useRef<Embedder | null>(null);
  const [imports, setImports] = useState<Record<string, ImportProgress>>({});
  const [train, setTrain] = useState<TrainState>({ status: 'idle' });
  const [model, setModel] = useState<TrainedModel | null>(null);
  const modelRef = useRef<TrainedModel | null>(null);
  modelRef.current = model;
  const [captureFor, setCaptureFor] = useState<string | null>(null); // one camera capture open at a time
  const [pendingFrames, setPendingFrames] = useState(0); // webcam frames still being embedded
  const [exportOpen, setExportOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const pushToast = useCallback((t: Omit<ToastState, 'at'>) => setToasts((ts) => [...ts, { ...t, at: Date.now() + Math.random() }].slice(-MAX_TOASTS)), []);
  const dismissToast = useCallback((at: number) => setToasts((ts) => ts.filter((x) => x.at !== at)), []);
  const deletedClasses = useRef(new Set<string>()); // stops a running import into a class that was deleted
  const [confirmClear, setConfirmClear] = useState<string | null>(null); // class id
  const [drawerFor, setDrawerFor] = useState<string | null>(null); // class id
  const mainRef = useRef<HTMLElement>(null);

  // Async work (imports, recording, training, preview) may finish after the user leaves the workspace.
  const alive = useRef(true);
  // Each base-model load gets a generation: a load that is superseded (remount, backend switch) disposes its result.
  const loadGen = useRef(0);
  /** (Re)loads the base model on the active backend; called on mount and after switching to WASM. */
  const loadBase = useCallback(async () => {
    const gen = ++loadGen.current;
    setBase('loading');
    embedder.current?.dispose();
    embedder.current = null;
    try {
      const e = await loadImageEmbedder(MOBILENET_URL);
      if (gen === loadGen.current && alive.current) { embedder.current = e; setBase('ready'); } else e.dispose();
    } catch {
      if (gen === loadGen.current && alive.current) setBase('error');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    initBackend().then(
      ({ backend: b, fellBack }) => {
        if (!alive.current) return;
        setBackend(b);
        if (fellBack) pushToast({ message: t.workspace.wasmNotice }); // FR-DEV-003: once, when the fallback happens
        return loadBase();
      },
      () => alive.current && setBase('error'),
    );
    return () => { alive.current = false; loadGen.current++; stopper.current?.abort(); embedder.current?.dispose(); embedder.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- mount only

  // NFR-MOT-005: no blur or decorative motion while the GPU is busy training.
  useEffect(() => {
    document.documentElement.dataset.training = String(train.status === 'training');
    return () => { delete document.documentElement.dataset.training; };
  }, [train.status]);

  // A new model replaces (and frees) the previous one; unmount frees the last.
  useEffect(() => () => model?.dispose(), [model]);

  // The project the current model was trained on; any later edit makes the model stale (FR-TRN-013).
  const trainedProject = useRef<Project | null>(null);
  const latestProject = useRef(project);
  latestProject.current = project;

  const embedCanvas = useCallback(async (canvas: HTMLCanvasElement) => {
    const e = embedder.current;
    if (!e) throw new Error('base model unavailable');
    const pixels = tf.browser.fromPixels(canvas);
    try { return await e.embed(pixels); } finally { pixels.dispose(); }
  }, []);

  const addSample = useCallback(async (classId: string, canvas: HTMLCanvasElement) => {
    const embedding = await embedCanvas(canvas);
    if (alive.current) update((p) => ops.addSample(p, classId, { id: newId(), thumb: thumbnail(canvas), embedding }));
  }, [embedCanvas]);

  async function addFiles(classId: string, files: File[]) {
    if (!embedder.current || files.length === 0) return;
    const progress: ImportProgress = { done: 0, total: files.length, skipped: 0 };
    setImports((s) => ({ ...s, [classId]: { ...progress } }));
    for (const file of files) {
      if (!alive.current) return;
      if (deletedClasses.current.has(classId)) break;
      try {
        const canvas = await imageFileToCanvas(file);
        if (!canvas) throw new Error('unsupported');
        await addSample(classId, canvas);
      } catch {
        progress.skipped++; // undecodable file or a failed embedding: never leave the card stuck "processing"
      }
      progress.done++;
      setImports((s) => ({ ...s, [classId]: { ...progress } }));
      await tf.nextFrame(); // one sample per frame keeps input responsive (NFR-PERF-003)
    }
  }

  // Webcam frames: a failed embedding drops that frame only.
  const captureInto = useCallback((classId: string) => (frame: HTMLCanvasElement) => {
    setPendingFrames((n) => n + 1);
    return addSample(classId, frame).catch(() => {}).finally(() => alive.current && setPendingFrames((n) => n - 1));
  }, [addSample]);

  // Reads the current model after the embedding resolves, so a retrain mid-flight never hits a disposed head.
  const classify = useCallback(async (frame: HTMLCanvasElement) => {
    const embedding = await embedCanvas(frame);
    const m = modelRef.current;
    if (!m) throw new Error('no model');
    return predict(m, embedding);
  }, [embedCanvas]);

  async function onTrain() {
    setCaptureFor(null); // release the camera: the preview needs it next, and exclusive cameras (Android) allow one opener
    const snapshot = latestProject.current; // what this run trains on
    const run = { ...settings };
    const controller = new AbortController();
    stopper.current = controller;
    setTrain({ status: 'training', epoch: 0, total: run.epochs });
    try {
      const trained = await trainClassifier(snapshot, run, {
        random: Math.random,
        signal: controller.signal,
        onEpoch: (epoch) => alive.current && setTrain({ status: 'training', epoch, total: run.epochs }),
      });
      if (!alive.current) return trained.dispose(); // left the workspace mid-training: free the head (NFR-REL-002)
      trainedProject.current = snapshot; // only on success: a failed or stopped run keeps the old model and its staleness
      setModel(trained);
      setTrain({ status: 'done' });
    } catch (e) {
      if (!alive.current) return;
      const kind = trainingErrorKind(e);
      setTrain(kind === 'aborted' ? { status: 'stopped' } : { status: 'error', kind, message: e instanceof Error ? e.message : String(e) });
    } finally {
      if (stopper.current === controller) stopper.current = null;
    }
  }

  // FR-TRN-008: after a GPU failure, move to WASM and reload the base model; the user then trains again with the
  // usual checks. The old model lives on the failed GPU backend, so it is dropped rather than kept.
  async function onTryWasm() {
    setBase('loading'); // locks Train and the cards while switching
    setTrain({ status: 'idle' });
    setModel(null);
    trainedProject.current = null;
    try {
      await switchToWasm();
      setBackend('wasm');
      await loadBase();
    } catch {
      if (alive.current) setBase('error');
    }
  }

  // Deletions are undoable for 5 s (FR-CLS-004, FR-SMP-007). What was removed is read from the latest rendered
  // project: useReducer may defer the updater, so it cannot report back synchronously.
  function deleteClass(id: string) {
    const { removed } = ops.removeClass(latestProject.current, id);
    if (!removed.cls) return;
    update((p) => ops.removeClass(p, id).project);
    deletedClasses.current.add(id);
    setImports(({ [id]: _, ...rest }) => rest); // a cancelled import must not keep Train blocked
    if (captureFor === id) setCaptureFor(null);
    if (drawerFor === id) setDrawerFor(null);
    pushToast({ message: fmt(t.classCard.deleted, { name: removed.cls.name }), action: { label: t.classCard.undo, run: () => update((p) => ops.restoreClass(p, removed)) } });
  }
  function deleteSample(classId: string, sampleId: string) {
    const { removed } = ops.removeSample(latestProject.current, classId, sampleId);
    if (!removed.sample) return;
    update((p) => ops.removeSample(p, classId, sampleId).project);
    pushToast({ message: t.classCard.sampleDeleted, action: { label: t.classCard.undo, run: () => update((p) => ops.restoreSample(p, removed)) } });
  }

  const training = train.status === 'training';
  const status = model ? modelStatus(trainedProject.current, project) : 'none';
  const importing = Object.values(imports).some((p) => p.done < p.total);
  const classMeta: ClassMeta[] | null = model && !training
    // Every model output keeps a label: a class deleted after training keeps its trained name (and the model goes stale).
    ? model.classIds.map((id) => {
        const c = project.classes.find((x) => x.id === id) ?? trainedProject.current?.classes.find((x) => x.id === id);
        return { id, name: c?.name ?? '?', color: c?.color ?? 1 };
      })
    : null;

  return (
    <div className="relative min-h-full flex flex-col">
      <TopBar title={t.start[type].title} leading={<IconButton label={t.workspace.back} onClick={onBack}><BackIcon /></IconButton>} />
      {base !== 'ready' && (
        // Overlaid under the top bar: in the flow it would push the viewport-height columns into a page scroll.
        <p role="status" className={`absolute top-12 inset-x-0 z-10 px-4 sm:px-6 py-2 bg-void/90 text-[13px] ${base === 'error' ? 'text-coral' : 'text-fog'}`}>
          {base === 'error' ? t.workspace.baseFailed : t.workspace.loadingBase}
        </p>
      )}
      {/* ≥1024px: a data-flow diagram (UI-SPEC §4.1, #18): classes → Training → Preview, the right two columns
          sticky and vertically centred, joined by FlowConnectors. Narrower screens stack (stepper: #12). */}
      <main ref={mainRef} className="relative flex-1 w-full p-3 sm:p-6 lg:px-10 lg:py-0 grid gap-3 sm:gap-4 lg:gap-x-12 xl:gap-x-20 2xl:gap-x-28 lg:justify-center items-start
        grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(300px,440px)_minmax(220px,280px)_minmax(300px,420px)]">
        <FlowConnectors container={mainRef} classes={project.classes} training={training}
          trained={!training && status === 'current'} />
        <div className="relative grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 lg:py-6 lg:min-h-[calc(100dvh-48px)] lg:content-center">
          {project.classes.map((c) => (
            <ClassCard key={c.id} cls={c} disabled={base !== 'ready' || training} progress={imports[c.id]} onFiles={(f) => addFiles(c.id, f)}
              captureOpen={captureFor === c.id}
              onToggleCapture={() => setCaptureFor((id) => (id === c.id ? null : c.id))}
              onCapture={captureInto(c.id)}
              onCameraLost={() => { setCaptureFor(null); pushToast({ message: t.webcam.lost }); }}
              actions={{
                checkName: (input) => ops.checkClassName(input, project.classes, c.id),
                onRename: (name) => update((p) => ops.renameClass(p, c.id, name)),
                onToggleEnabled: () => update((p) => ops.toggleEnabled(p, c.id)),
                onClearAll: () => setConfirmClear(c.id),
                onDelete: () => deleteClass(c.id),
                onViewAll: () => setDrawerFor(c.id),
              }} />
          ))}
          <button type="button" disabled={training} onClick={() => update((p) => ops.addClass(p, className))}
            className="flex items-center justify-center gap-2 min-h-14 rounded-md border border-dashed border-[var(--line)] text-fog hover:text-snow hover:bg-white/5 press disabled:opacity-40">
            <PlusIcon className="size-4" /> {t.classCard.addClass}
          </button>
          {ops.tooManyClasses(project) && <p role="status" className="text-[13px] text-chalk pl-3 border-l-2 border-signal-blue">{t.classCard.tooMany}</p>}
        </div>
        <div data-flow-scroll className="relative lg:sticky lg:top-12 lg:h-[calc(100dvh-48px)] lg:flex lg:flex-col lg:overflow-y-auto lg:py-6 lg:px-8 lg:-mx-8">
          <div className="lg:my-auto">
          <TrainPanel readiness={trainingReadiness(project)} state={train} canStart={base === 'ready' && !importing && pendingFrames === 0}
            onTrain={onTrain} onStop={() => stopper.current?.abort()}
            settings={settings} defaults={DEFAULT_SETTINGS[type]} onSettings={setSettings}
            reducedBatch={(() => { const b = effectiveBatchSize(settings.batchSize, trainingSampleCount(project)); return b.reduced ? b.batchSize : null; })()}
            modelStatus={status} canTryWasm={backend !== 'wasm'} onTryWasm={onTryWasm} />
          </div>
        </div>
        <div data-flow-scroll className="relative lg:sticky lg:top-12 lg:h-[calc(100dvh-48px)] lg:flex lg:flex-col lg:overflow-y-auto lg:py-6 lg:px-8 lg:-mx-8">
          <div className="lg:my-auto">
          <PreviewPanel classes={classMeta} classify={classify} cameraBusy={captureFor !== null} onExport={() => setExportOpen(true)} />
          </div>
        </div>
      </main>

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)}
        stale={status === 'stale'}
        build={() => {
          const e = embedder.current, m = modelRef.current;
          if (!e || !m || !classMeta) return Promise.reject(new Error('no model'));
          return exportTfjsPackage(e, m, classMeta.map((c) => c.name));
        }} />

      <ConfirmDialog open={!!confirmClear}
        title={fmt(t.classCard.confirmClearTitle, { n: project.classes.find((c) => c.id === confirmClear)?.samples.length ?? 0, name: project.classes.find((c) => c.id === confirmClear)?.name ?? '' })}
        body={t.classCard.confirmClearBody} confirmLabel={t.classCard.confirmClear}
        onConfirm={() => { const id = confirmClear; setConfirmClear(null); if (id) update((p) => ops.clearSamples(p, id)); }}
        onCancel={() => setConfirmClear(null)} />

      <SamplesDrawer open={!!drawerFor} title={fmt(t.classCard.allSamples, { name: project.classes.find((c) => c.id === drawerFor)?.name ?? '' })}
        samples={project.classes.find((c) => c.id === drawerFor)?.samples ?? []}
        onDelete={(sampleId) => drawerFor && deleteSample(drawerFor, sampleId)} onClose={() => setDrawerFor(null)}>
        {/* A modal dialog makes the page inert: Undo must live inside it while it is open. */}
        {drawerFor && <Toasts toasts={toasts} onDismiss={dismissToast} />}
      </SamplesDrawer>

      {!drawerFor && <Toasts toasts={toasts} onDismiss={dismissToast} />}
    </div>
  );
}
