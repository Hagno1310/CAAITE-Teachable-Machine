import * as tf from '@tensorflow/tfjs';
import { useEffect, useReducer, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, predict, trainClassifier, type TrainedModel } from '../core/classifier';
import { loadImageEmbedder, type Embedder } from '../core/embedder';
import { createProject, newId, type Project, type Sample } from '../core/project';
import type { ProjectType } from '../core/projectTypes';
import { trainingReadiness } from '../core/training';
import { ClassCard, type ImportProgress } from './ClassCard';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { BackIcon } from './icons';
import { imageFileToCanvas, thumbnail } from './imageInput';
import { PreviewPanel, type PreviewResult } from './PreviewPanel';
import { IconButton, TopBar } from './StartScreen';
import { TrainPanel, type TrainState } from './TrainPanel';

const MOBILENET_URL = `${import.meta.env.BASE_URL}models/mobilenet_v2_035_224/model.json`;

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
  const [preview, setPreview] = useState<{ busy: boolean; error: boolean; result: PreviewResult | null }>({ busy: false, error: false, result: null });

  // Async work (imports, training, preview) may finish after the user leaves the workspace.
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

  // Any change to the data after training means "trained" no longer describes the data (stale banner: #6).
  const trainedProject = useRef<Project | null>(null);
  useEffect(() => {
    if (trainedProject.current && trainedProject.current !== project) setTrain((s) => (s.status === 'done' ? { status: 'idle' } : s));
  }, [project]);

  const embedCanvas = async (canvas: HTMLCanvasElement) => {
    const e = embedder.current;
    if (!e) throw new Error('base model unavailable');
    const pixels = tf.browser.fromPixels(canvas);
    try { return await e.embed(pixels); } finally { pixels.dispose(); }
  };

  async function addFiles(classId: string, files: File[]) {
    if (!embedder.current || files.length === 0) return;
    const progress: ImportProgress = { done: 0, total: files.length, skipped: 0 };
    setImports((s) => ({ ...s, [classId]: { ...progress } }));
    for (const file of files) {
      if (!alive.current) return;
      try {
        const canvas = await imageFileToCanvas(file);
        if (!canvas) throw new Error('unsupported');
        const embedding = await embedCanvas(canvas);
        if (!alive.current) return;
        dispatch({ type: 'addSample', classId, sample: { id: newId(), thumb: thumbnail(canvas), embedding } });
      } catch {
        progress.skipped++; // undecodable file or a failed embedding: never leave the card stuck "processing"
      }
      progress.done++;
      setImports((s) => ({ ...s, [classId]: { ...progress } }));
      await tf.nextFrame(); // one sample per frame keeps input responsive (NFR-PERF-003)
    }
  }

  async function onTrain() {
    const settings = DEFAULT_SETTINGS[project.type];
    setTrain({ status: 'training', epoch: 0, total: settings.epochs });
    setPreview({ busy: false, error: false, result: null });
    try {
      const trained = await trainClassifier(project, settings, {
        random: Math.random,
        onEpoch: (epoch) => alive.current && setTrain({ status: 'training', epoch, total: settings.epochs }),
      });
      if (!alive.current) return trained.dispose(); // left the workspace mid-training: free the head (NFR-REL-002)
      trainedProject.current = project;
      setModel(trained);
      setTrain({ status: 'done' });
    } catch (e) {
      if (alive.current) setTrain({ status: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }

  async function onPreviewFile(file: File) {
    if (!model) return;
    setPreview((p) => ({ ...p, busy: true, error: false }));
    try {
      const canvas = await imageFileToCanvas(file);
      if (!canvas) throw new Error('unsupported');
      const probs = predict(model, await embedCanvas(canvas));
      const rows = model.classIds.map((id, i) => {
        const c = project.classes.find((x) => x.id === id)!;
        return { id, name: c.name, color: c.color, confidence: probs[i] };
      });
      if (alive.current) setPreview({ busy: false, error: false, result: { image: thumbnail(canvas), rows } });
    } catch {
      if (alive.current) setPreview((p) => ({ ...p, busy: false, error: true }));
    }
  }

  const training = train.status === 'training';
  const importing = Object.values(imports).some((p) => p.done < p.total);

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
            <ClassCard key={c.id} cls={c} disabled={base !== 'ready' || training} progress={imports[c.id]} onFiles={(f) => addFiles(c.id, f)} />
          ))}
        </div>
        <div className="lg:sticky lg:top-16">
          <TrainPanel readiness={trainingReadiness(project)} state={train} canStart={base === 'ready' && !importing && !preview.busy} onTrain={onTrain} />
        </div>
        <div className="lg:sticky lg:top-16">
          <PreviewPanel hasModel={!!model && !training} busy={preview.busy} error={preview.error} result={preview.result} onFile={onPreviewFile} />
        </div>
      </main>
    </div>
  );
}
