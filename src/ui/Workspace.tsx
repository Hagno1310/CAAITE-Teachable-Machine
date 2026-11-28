import * as tf from '@tensorflow/tfjs';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, predict, trainClassifier, type TrainedModel } from '../core/classifier';
import { exportTfjsPackage } from '../core/export';
import { loadImageEmbedder, type Embedder } from '../core/embedder';
import { createProject, newId, type Project, type Sample } from '../core/project';
import type { ProjectType } from '../core/projectTypes';
import { trainingReadiness } from '../core/training';
import { ClassCard, type ImportProgress } from './ClassCard';
import { ExportDialog } from './ExportDialog';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { BackIcon, CloseIcon } from './icons';
import { imageFileToCanvas, thumbnail } from './imageInput';
import { PreviewPanel, type ClassMeta } from './PreviewPanel';
import { IconButton, TopBar } from './StartScreen';
import { TrainPanel, type TrainState } from './TrainPanel';

const MOBILENET_URL = `${import.meta.env.BASE_URL}models/mobilenet_v2_035_224/model.json`;
const TOAST_MS = 5000;

type Action = { type: 'addSample'; classId: string; sample: Sample };

function reducer(p: Project, a: Action): Project {
  switch (a.type) {
    case 'addSample':
      return { ...p, classes: p.classes.map((c) => (c.id === a.classId ? { ...c, samples: [...c.samples, a.sample] } : c)) };
  }
}

/** S1 workspace (UI-SPEC §4). */
export function Workspace({ type, onBack }: { type: ProjectType; onBack: () => void }) {
  const { t } = useI18n();
  const [project, dispatch] = useReducer(reducer, undefined, () => createProject(type, (n) => fmt(t.workspace.className, { n })));
  const [base, setBase] = useState<'loading' | 'ready' | 'error'>('loading');
  const embedder = useRef<Embedder | null>(null);
  const [imports, setImports] = useState<Record<string, ImportProgress>>({});
  const [train, setTrain] = useState<TrainState>({ status: 'idle' });
  const [model, setModel] = useState<TrainedModel | null>(null);
  const modelRef = useRef<TrainedModel | null>(null);
  modelRef.current = model;
  const [captureFor, setCaptureFor] = useState<string | null>(null); // one camera capture open at a time
  const [pendingFrames, setPendingFrames] = useState(0); // webcam frames still being embedded
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; at: number } | null>(null); // `at` restarts the timer for a repeated message

  // Async work (imports, recording, training, preview) may finish after the user leaves the workspace.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    loadImageEmbedder(MOBILENET_URL).then(
      (e) => { if (alive.current) { embedder.current = e; setBase('ready'); } else e.dispose(); },
      () => alive.current && setBase('error'),
    );
    return () => { alive.current = false; embedder.current?.dispose(); embedder.current = null; };
  }, []);

  // A new model replaces (and frees) the previous one; unmount frees the last.
  useEffect(() => () => model?.dispose(), [model]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [toast]);

  // Any change to the data after training means "trained" no longer describes the data (stale banner: #6).
  const trainedProject = useRef<Project | null>(null);
  const latestProject = useRef(project);
  latestProject.current = project;
  useEffect(() => {
    if (trainedProject.current && trainedProject.current !== project) setTrain((s) => (s.status === 'done' ? { status: 'idle' } : s));
  }, [project]);

  const embedCanvas = useCallback(async (canvas: HTMLCanvasElement) => {
    const e = embedder.current;
    if (!e) throw new Error('base model unavailable');
    const pixels = tf.browser.fromPixels(canvas);
    try { return await e.embed(pixels); } finally { pixels.dispose(); }
  }, []);

  const addSample = useCallback(async (classId: string, canvas: HTMLCanvasElement) => {
    const embedding = await embedCanvas(canvas);
    if (alive.current) dispatch({ type: 'addSample', classId, sample: { id: newId(), thumb: thumbnail(canvas), embedding } });
  }, [embedCanvas]);

  async function addFiles(classId: string, files: File[]) {
    if (!embedder.current || files.length === 0) return;
    const progress: ImportProgress = { done: 0, total: files.length, skipped: 0 };
    setImports((s) => ({ ...s, [classId]: { ...progress } }));
    for (const file of files) {
      if (!alive.current) return;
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
    const settings = DEFAULT_SETTINGS[project.type];
    setCaptureFor(null); // release the camera: the preview needs it next, and exclusive cameras (Android) allow one opener
    const snapshot = project; // what this run trains on
    setTrain({ status: 'training', epoch: 0, total: settings.epochs });
    try {
      const trained = await trainClassifier(project, settings, {
        random: Math.random,
        onEpoch: (epoch) => alive.current && setTrain({ status: 'training', epoch, total: settings.epochs }),
      });
      if (!alive.current) return trained.dispose(); // left the workspace mid-training: free the head (NFR-REL-002)
      trainedProject.current = snapshot; // only on success: a failed run keeps the old model *and* its staleness
      setModel(trained);
      // A frame that was still embedding may have landed during training: then the model is already behind.
      setTrain(latestProject.current === snapshot ? { status: 'done' } : { status: 'idle' });
    } catch (e) {
      if (alive.current) setTrain({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }

  const training = train.status === 'training';
  const importing = Object.values(imports).some((p) => p.done < p.total);
  const classMeta: ClassMeta[] | null = model && !training
    ? model.classIds.flatMap((id) => { const c = project.classes.find((x) => x.id === id); return c ? [{ id, name: c.name, color: c.color }] : []; })
    : null;

  return (
    <div className="min-h-full flex flex-col">
      <TopBar title={t.start[type].title} leading={<IconButton label={t.workspace.back} onClick={onBack}><BackIcon /></IconButton>} />
      {base !== 'ready' && (
        <p role="status" className={`px-4 sm:px-6 py-2 text-[13px] ${base === 'error' ? 'text-coral' : 'text-fog'}`}>
          {base === 'error' ? t.workspace.baseFailed : t.workspace.loadingBase}
        </p>
      )}
      <main className="flex-1 w-full p-3 sm:p-6 grid gap-3 sm:gap-4 lg:grid-cols-[minmax(320px,1.2fr)_minmax(240px,300px)_minmax(300px,1fr)] items-start">
        <div className="grid gap-3 sm:gap-4">
          {project.classes.map((c) => (
            <ClassCard key={c.id} cls={c} disabled={base !== 'ready' || training} progress={imports[c.id]} onFiles={(f) => addFiles(c.id, f)}
              captureOpen={captureFor === c.id}
              onToggleCapture={() => setCaptureFor((id) => (id === c.id ? null : c.id))}
              onCapture={captureInto(c.id)}
              onCameraLost={() => { setCaptureFor(null); setToast({ message: t.webcam.lost, at: Date.now() }); }} />
          ))}
        </div>
        <div className="lg:sticky lg:top-16">
          <TrainPanel readiness={trainingReadiness(project)} state={train} canStart={base === 'ready' && !importing && pendingFrames === 0} onTrain={onTrain} />
        </div>
        <div className="lg:sticky lg:top-16">
          <PreviewPanel classes={classMeta} classify={classify} cameraBusy={captureFor !== null} onExport={() => setExportOpen(true)} />
        </div>
      </main>

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)}
        stale={!!model && trainedProject.current !== project}
        build={() => {
          const e = embedder.current, m = modelRef.current;
          if (!e || !m || !classMeta) return Promise.reject(new Error('no model'));
          return exportTfjsPackage(e, m, classMeta.map((c) => c.name));
        }} />

      <div role="status" aria-live="polite" className="fixed z-20 bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:bottom-6 flex justify-center pointer-events-none">
        {toast && (
          <p className="pointer-events-auto flex items-start gap-2 max-w-[360px] bg-graphite rounded-md hairline shadow-panel py-2 pl-4 pr-1 motion-safe:animate-rise">
            <span className="py-2.5 leading-[1.45]">{toast.message}</span>
            <IconButton label={t.classCard.dismiss} onClick={() => setToast(null)}><CloseIcon className="size-4" /></IconButton>
          </p>
        )}
      </div>
    </div>
  );
}
