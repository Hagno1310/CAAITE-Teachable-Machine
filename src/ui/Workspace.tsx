import * as tf from '@tensorflow/tfjs';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, predict, trainClassifier, type TrainedModel, type TrainingSettings } from '../core/classifier';
import * as ops from '../core/classes';
import { safeFileName } from '../core/fileName';
import { createProject, newId, type Project } from '../core/project';
import { FILE_EXT, writeProjectFile } from '../core/projectFile';
import { enabledProjectTypes } from '../core/projectTypes';
import { createAutosaver, lowOnStorage } from '../core/autosave';
import { deleteAutosave, putAutosave, storageEstimate } from '../platform/autosaveStore';
import { saveFile, type SaveTarget } from '../platform/files';
import type { ProjectType } from '../core/projectTypes';
import { effectiveBatchSize, trainingSampleCount } from '../core/settings';
import { modelStatus, slowTrainingWarning, trainingErrorKind, trainingReadiness } from '../core/training';
import { keepAwake } from '../platform/device';
import { isAndroid } from './camera';
import { NextStep, Stepper, type Step } from './Stepper';
import { NARROW, useMediaQuery } from './useMediaQuery';
import { initBackend, switchToWasm, type Backend } from './backend';
import { loadExtractor, type Extractor } from './extractor';
import type { Person } from './KeypointsOverlay';
import { ClassCard, type ImportProgress, type SkipReason } from './ClassCard';
import { ExportDialog } from './ExportDialog';
import { FlowConnectors } from './FlowConnectors';
import { ModelInsights } from './ModelInsights';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { BackIcon, PlusIcon } from './icons';
import { ConfirmDialog, ImportReportDialog, SamplesDrawer, UnsavedDialog } from './Modal';
import { readAudioPack, readSamplePack, writeAudioPack, writeSamplePack } from '../core/samplePack';
import { imageFileToCanvas, spectrogramThumb, thumbnail } from './imageInput';
import { PreviewPanel, type ClassMeta } from './PreviewPanel';
import { ProjectMenu } from './ProjectMenu';
import { dataUrlToBytes, fromProjectFile, pickProject, toProjectFile, type OpenedProject } from './projectIO';
import { IconButton, TopBar } from './StartScreen';
import { MAX_TOASTS, Toasts, type ToastState } from './Toast';
import { TrainPanel, type TrainState } from './TrainPanel';


/** Every change is a pure core operation applied to the latest project (concurrent imports/recording stay safe). */
const apply = (p: Project, op: (p: Project) => Project) => op(p);

/** S1 workspace (UI-SPEC §4). */
export function Workspace({ type, opened, onExit, onOpen }: {
  type: ProjectType;
  /** A .tmc file to open into this workspace (its samples' features are recomputed first). */
  opened?: OpenedProject;
  onExit: () => void;
  onOpen: (o: OpenedProject) => void;
}) {
  const { t } = useI18n();
  const className = useCallback((n: number) => fmt(t.workspace.className, { n }), [t]);
  const [project, update] = useReducer(apply, undefined, () => (opened ? { type, classes: [] } : createProject(type, className, t.audio.background)));
  const [name, setName] = useState(opened?.name ?? t.project.untitled);
  const savedName = useRef(name); // a rename is an unsaved change too
  const target = useRef<SaveTarget | undefined>(opened?.target);
  const [opening, setOpening] = useState<{ done: number; total: number } | null>(opened ? { done: 0, total: 0 } : null);
  // A pending "leave": after Save, an action that needs a fresh click (a file picker) is not run automatically —
  // the save dialog consumed the user activation, so its picker would silently not open.
  const [pendingLeave, setPendingLeave] = useState<{ run: () => void; needsClick: boolean } | null>(null);
  const saving = useRef(false);
  const [base, setBase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [backend, setBackend] = useState<Backend | null>(null);
  const [settings, setSettings] = useState<TrainingSettings>(opened?.file.settings ?? DEFAULT_SETTINGS[type]);
  const stopper = useRef<AbortController | null>(null);
  const extractor = useRef<Extractor | null>(null); // the project type's base model
  const [importState, setImports] = useState<Record<string, ImportProgress>>({});
  const imports = useRef(importState);
  imports.current = importState;
  const [train, setTrain] = useState<TrainState>({ status: 'idle' });
  const [model, setModel] = useState<TrainedModel | null>(null);
  const modelRef = useRef<TrainedModel | null>(null);
  modelRef.current = model;
  const [captureFor, setCaptureFor] = useState<string | null>(null); // one camera capture open at a time
  const [pendingFrames, setPendingFrames] = useState(0); // webcam frames still being embedded
  const [exportOpen, setExportOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const pushToast = useCallback((t: Omit<ToastState, 'at'>) => setToasts((ts) => [...ts, { ...t, at: Date.now() + Math.random() }].slice(-MAX_TOASTS)), []);
  const dismissToast = useCallback((at: number) => setToasts((ts) => ts.filter((x) => x.at !== at)), []);
  const deletedClasses = useRef(new Set<string>()); // stops a running import into a class that was deleted
  const [confirmClear, setConfirmClear] = useState<string | null>(null); // class id
  const [drawerFor, setDrawerFor] = useState<string | null>(null); // class id
  const [report, setReport] = useState<{ className: string; rows: { name: string; reason: SkipReason }[] } | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const narrow = useMediaQuery(NARROW);
  const [step, setStep] = useState<Step>(1);

  // Async work (imports, recording, training, preview) may finish after the user leaves the workspace.
  const alive = useRef(true);
  // Each base-model load gets a generation: a load that is superseded (remount, backend switch) disposes its result.
  const loadGen = useRef(0);
  /** (Re)loads the base model on the active backend; called on mount and after switching to WASM. */
  const loadBase = useCallback(async () => {
    const gen = ++loadGen.current;
    setBase('loading');
    extractor.current?.dispose();
    extractor.current = null;
    try {
      const e = await loadExtractor(type, { inWorker: tf.getBackend() !== 'wasm' }); // FR-TRN-008: WASM stays on the main thread
      if (gen === loadGen.current && alive.current) { extractor.current = e; setBase('ready'); } else e.dispose();
    } catch {
      if (gen === loadGen.current && alive.current) setBase('error');
    }
  }, [type]);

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
    return () => { alive.current = false; loadGen.current++; stopper.current?.abort(); extractor.current?.dispose(); extractor.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- mount only

  // Opening a .tmc (FR-PRJ-004): recompute every feature with the base model, then show the project as saved.
  useEffect(() => {
    if (opened && opening && base === 'error') setOpening(null); // show the base-model error, not an endless overlay
    if (!opened || base !== 'ready' || !opening || opening.total > 0 || opening.done > 0) return;
    let cancelled = false;
    fromProjectFile(opened.file, extract, (done, total) => !cancelled && setOpening({ done, total: Math.max(total, 1) }), () => cancelled || !alive.current)
      .then((r) => {
        if (!r || cancelled) { r?.model?.dispose(); return; }
        update(() => r.project);
        setModel(r.model);
        // A model saved as current matches the opened data; a stale one stays stale.
        trainedProject.current = r.model ? (opened.file.model?.stale ? { type, classes: [] } : r.project) : null;
        // A recovered autosave is unsaved work: compare against an empty project so it shows as changed.
        saved.current = opened.recoveredFrom ? { project: { type, classes: [] }, settings: opened.file.settings, model: null } : { project: r.project, settings: opened.file.settings, model: r.model };
        setOpening(null);

      }, () => {
        if (cancelled) return;
        // FR-PRJ-006: a file that fails while loading must not stay attached: Ctrl+S would overwrite it with nothing.
        const fresh = createProject(type, className, t.audio.background);
        update(() => fresh);
        target.current = undefined;
        setName(t.project.untitled);
        savedName.current = t.project.untitled;
        saved.current = { project: fresh, settings: DEFAULT_SETTINGS[type], model: null };
        setSettings(DEFAULT_SETTINGS[type]);
        setOpening(null);
        pushToast({ message: t.project.corrupt });
      });
    return () => {
      cancelled = true;
      setOpening((o) => (o ? { done: 0, total: 0 } : o)); // restart cleanly when the base model is ready again
    };
  }, [base]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the base model is ready

  // NFR-MOT-005: no blur or decorative motion while the GPU is busy training. FR-TRN-010: the screen stays on.
  useEffect(() => {
    const on = train.status === 'training';
    document.documentElement.dataset.training = String(on);
    if (on) void keepAwake(true);
    return () => { delete document.documentElement.dataset.training; if (on) void keepAwake(false); };
  }, [train.status]);

  // A new model replaces (and frees) the previous one; unmount frees the last.
  useEffect(() => () => model?.dispose(), [model]);

  // The project the current model was trained on; any later edit makes the model stale (FR-TRN-013).
  const trainedProject = useRef<Project | null>(null);
  const latestProject = useRef(project);
  latestProject.current = project;
  // What was last saved/opened; anything different is an unsaved change (FR-PRJ-005).
  const saved = useRef<{ project: Project; settings: TrainingSettings; model: TrainedModel | null }>({ project, settings, model: null });

  const extract = useCallback(async (input: HTMLCanvasElement | Float32Array) => {
    const e = extractor.current;
    if (!e) throw new Error('base model unavailable');
    return e.extract(input);
  }, []);

  /** Adds the frame as a sample. Pose: a frame without a (clear enough) person is not added (FR-SMP-010) and
   *  resolves null; otherwise resolves the detected person (undefined for Image) so the capture can draw it. */
  const addSample = useCallback(async (classId: string, canvas: HTMLCanvasElement): Promise<Person> => {
    const { embedding, keypoints } = await extract(canvas);
    if (keypoints === null) return null;
    if (alive.current) update((p) => ops.addSample(p, classId, { id: newId(), thumb: thumbnail(canvas), embedding, ...(keypoints ? { keypoints } : {}) }));
    return keypoints;
  }, [extract]);

  /** Sample packs are unpacked into their images; whatever is not taken is reported (FR-SMP-005/006). */
  async function expandPacks(files: File[]): Promise<{ images: File[]; skipped: ImportProgress['skipped'] }> {
    const images: File[] = [];
    const skipped: ImportProgress['skipped'] = [];
    for (const f of files) {
      if (!/\.zip$/i.test(f.name) && f.type !== 'application/zip') { images.push(f); continue; }
      let bytes: Uint8Array;
      try { bytes = new Uint8Array(await f.arrayBuffer()); } catch { skipped.push({ name: f.name, reason: 'packCorrupt' }); continue; }
      const r = readSamplePack(bytes);
      if (!r.ok) { skipped.push({ name: f.name, reason: r.error === 'corrupt' ? 'packCorrupt' : r.error === 'unsafe' ? 'packUnsafe' : 'packTooLarge' }); continue; }
      r.images.forEach((i) => images.push(new File([i.bytes as BlobPart], i.name, { type: i.type })));
      r.skipped.forEach((s) => skipped.push({ name: `${f.name}/${s.name}`, reason: s.reason }));
    }
    return { images, skipped };
  }

  /** Audio (#14): 1-second spectrograms become samples; the spectrogram is kept for .tmc and sample packs. */
  const addSpectrograms = useCallback(async (classId: string, spectrograms: Float32Array[]) => {
    for (const spectrogram of spectrograms) {
      const { embedding } = await extract(spectrogram);
      if (!alive.current) return;
      update((p) => ops.addSample(p, classId, { id: newId(), thumb: spectrogramThumb(spectrogram), embedding, spectrogram }));
      await tf.nextFrame();
    }
  }, [extract]);

  /** Audio imports only sample packs this app made (FR-SMP-013); everything else is reported. */
  async function addAudioPacks(classId: string, dropped: File[]) {
    const progress: ImportProgress = { done: 0, total: dropped.length, added: 0, skipped: [] };
    setImports((s) => ({ ...s, [classId]: { ...progress } }));
    for (const f of dropped) {
      if (!alive.current || deletedClasses.current.has(classId)) return;
      const r = /\.zip$/i.test(f.name) || f.type === 'application/zip' ? readAudioPack(new Uint8Array(await f.arrayBuffer().catch(() => new ArrayBuffer(0)))) : null;
      if (!r || (!r.ok && r.error === 'notAudioPack')) progress.skipped.push({ name: f.name, reason: 'notAudioPack' });
      else if (!r.ok) progress.skipped.push({ name: f.name, reason: r.error === 'unsafe' ? 'packUnsafe' : r.error === 'tooLarge' ? 'packTooLarge' : 'packCorrupt' });
      else {
        try {
          await addSpectrograms(classId, r.spectrograms.map((s) => s.data));
          progress.added += r.spectrograms.length;
        } catch {
          progress.skipped.push({ name: f.name, reason: 'packCorrupt' });
        }
        r.skipped.forEach((s) => progress.skipped.push({ name: `${f.name}/${s.name}`, reason: s.reason }));
      }
      progress.done++;
      setImports((s) => ({ ...s, [classId]: { ...progress } }));
    }
    finishImport(classId, progress);
  }

  async function addFiles(classId: string, dropped: File[]) {
    if (!extractor.current || dropped.length === 0) return;
    if (type === 'audio') return addAudioPacks(classId, dropped);
    // Busy from the first moment, so the card refuses a second import while packs are still being read.
    setImports((s) => ({ ...s, [classId]: { done: 0, total: dropped.length, added: 0, skipped: [] } }));
    const { images: files, skipped } = await expandPacks(dropped);
    if (!alive.current || deletedClasses.current.has(classId)) return;
    const progress: ImportProgress = { done: 0, total: files.length, added: 0, skipped };
    setImports((s) => ({ ...s, [classId]: { ...progress } }));
    for (const file of files) {
      if (!alive.current) return;
      if (deletedClasses.current.has(classId)) break;
      const canvas = await imageFileToCanvas(file).catch(() => null);
      if (!canvas) {
        progress.skipped.push({ name: file.name, reason: /\.(png|jpe?g|bmp)$/i.test(file.name) ? 'undecodable' : 'unsupported' });
      } else {
        try {
          if ((await addSample(classId, canvas)) === null) progress.skipped.push({ name: file.name, reason: 'noPerson' });
          else progress.added++;
        } catch {
          progress.skipped.push({ name: file.name, reason: 'undecodable' }); // never leave the card stuck "processing"
        }
      }
      progress.done++;
      setImports((s) => ({ ...s, [classId]: { ...progress } }));
      await tf.nextFrame(); // one sample per frame keeps input responsive (NFR-PERF-003)
    }
    finishImport(classId, progress);
  }

  function finishImport(classId: string, progress: ImportProgress) {
    // A class deleted mid-import: deleteClass already cleared its progress; writing it back would block Train.
    if (!alive.current || deletedClasses.current.has(classId)) return;
    setImports((s) => ({ ...s, [classId]: { ...progress } }));
    // FR-SMP-005: the import report (also reachable from the card afterwards). Read `t` now: the language may
    // have changed during a long import.
    const tt = current.current.t;
    const rows = progress.skipped;
    pushToast({
      message: fmt(tt.importReport.summary, { added: progress.added, skipped: rows.length }),
      action: rows.length ? { label: tt.importReport.details, run: () => showReport(classId) } : undefined,
    });
  }

  function showReport(classId: string) {
    const rows = imports.current?.[classId]?.skipped ?? [];
    setReport({ className: latestProject.current.classes.find((c) => c.id === classId)?.name ?? '', rows });
  }

  async function downloadPack(classId: string) {
    const c = latestProject.current.classes.find((x) => x.id === classId);
    if (!c || c.samples.length === 0) return;
    const bytes = type === 'audio' ? writeAudioPack(c.samples.flatMap((s) => (s.spectrogram ? [s.spectrogram] : []))) : writeSamplePack(c.samples.map((s) => dataUrlToBytes(s.thumb)));
    await saveFile(bytes, safeFileName(c.name, 'zip'), 'zip', t.classCard.packType).catch((e) =>
      pushToast({ message: fmt(t.project.saveFailed, { message: e instanceof Error ? e.message : String(e) }) }));
  }

  // Webcam frames: a failed embedding drops that frame only.
  const captureInto = useCallback((classId: string) => (frame: HTMLCanvasElement) => {
    setPendingFrames((n) => n + 1);
    return addSample(classId, frame).catch(() => undefined).finally(() => alive.current && setPendingFrames((n) => n - 1));
  }, [addSample]);
  // Audio: split recordings count as frames still being embedded, so Train waits for them (a snapshot taken
  // mid-way would train on fewer samples and come out stale).
  const captureAudio = (classId: string, spectrograms: Float32Array[]) => {
    setPendingFrames((n) => n + spectrograms.length);
    addSpectrograms(classId, spectrograms).catch(() => {}).finally(() => alive.current && setPendingFrames((n) => n - spectrograms.length));
  };
  // Pose: between captures the capture view keeps showing the detected person (FR-PRV-005).
  const detect = type === 'pose' ? (frame: HTMLCanvasElement) => extract(frame).then((f) => f.keypoints ?? null) : undefined;

  // Reads the current model after the embedding resolves, so a retrain mid-flight never hits a disposed head.
  const classifyAudio = useCallback(async (spectrogram: Float32Array) => {
    const { embedding } = await extract(spectrogram);
    const m = modelRef.current;
    if (!m) throw new Error('no model');
    return predict(m, embedding);
  }, [extract]);

  const classify = useCallback(async (frame: HTMLCanvasElement) => {
    const { embedding, keypoints } = await extract(frame);
    const m = modelRef.current;
    if (!m) throw new Error('no model');
    return { values: await predict(m, embedding), keypoints };
  }, [extract]);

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
  const dirty = !opening && (project !== saved.current.project || settings !== saved.current.settings || model !== saved.current.model || name !== savedName.current);

  /** FR-PRJ-003/008: returns true when saved; on failure the data stays in the app and the user is told why. */
  async function save(as: boolean): Promise<boolean> {
    if (saving.current) return false; // one save picker at a time
    saving.current = true;
    try {
      const file = await toProjectFile(project, settings, model, status);
      const bytes = writeProjectFile(file, __APP_VERSION__);
      const where = await saveFile(bytes, safeFileName(name, FILE_EXT), FILE_EXT, t.project.fileType, as ? undefined : target.current);
      if (!where) return false; // cancelled the picker
      // With a real file handle the file name is the project name; a plain download keeps the user's name.
      const newName = where.handle ? where.name.replace(/\.tmc$/i, '') : name;
      if (where.handle) target.current = where;
      setName(newName);
      savedName.current = newName;
      saved.current = { project, settings, model };
      pushToast({ message: fmt(t.project.saved, { name: newName }) });
      return true;
    } catch (e) {
      pushToast({ message: fmt(t.project.saveFailed, { message: e instanceof Error ? e.message : String(e) }) });
      return false;
    } finally {
      saving.current = false;
    }
  }

  // Autosave (FR-REC-001, ADR-0005): while there are unsaved changes, the project is kept in IndexedDB as .tmc
  // bytes, written at most 2 s after each change. Saving, or deciding to leave, removes it.
  const current = useRef({ settings, model, name, status, t, pushToast });
  current.current = { settings, model, name, status, t, pushToast };
  const sessionKey = useRef(crypto.randomUUID()); // this workspace's own autosave record
  const handedOff = useRef(false);
  const warnedLowStorage = useRef(false);
  const autosaver = useRef<ReturnType<typeof createAutosaver> | null>(null);
  useEffect(() => {
    const a = createAutosaver(async () => {
      const p = latestProject.current;
      const { settings: st, model: m, name: n, status: s, t: tt, pushToast: toast } = current.current;
      const warn = () => { if (!warnedLowStorage.current) { warnedLowStorage.current = true; toast({ message: tt.project.lowStorage }); } };
      const file = await toProjectFile(p, st, m, s);
      try {
        await putAutosave(sessionKey.current, {
          savedAt: Date.now(), name: n,
          classes: p.classes.length, samples: p.classes.reduce((k, c) => k + c.samples.length, 0),
          bytes: writeProjectFile(file, __APP_VERSION__),
        });
      } catch (e) {
        warn(); // most likely QuotaExceededError: say so instead of failing silently (FR-REC-004)
        throw e;
      }
      if (lowOnStorage(await storageEstimate())) warn();
    });
    autosaver.current = a;
    return () => a.dispose();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one autosaver per workspace
  useEffect(() => {
    if (opening) return;
    if (dirty) {
      autosaver.current?.changed();
      // Recovered work now lives in this workspace: once its own autosave is stored, drop the record it came from.
      const from = opened?.recoveredFrom;
      if (from && !handedOff.current) {
        handedOff.current = true;
        void autosaver.current?.flush().then(() => deleteAutosave(from));
      }
    }
    // Nothing unsaved: cancel what is pending, let a running write finish, then remove only this session's record.
    else void autosaver.current?.reset().then(() => deleteAutosave(sessionKey.current));
  }, [project, settings, model, name, dirty, opening]);

  // FR-TRN-009: on Android, going to the background cancels training (the WebView is throttled or killed there);
  // the user is told when they come back, not while away.
  const cancelledAway = useRef(false);
  useEffect(() => {
    if (!isAndroid()) return;
    const on = () => {
      if (document.visibilityState === 'hidden') {
        if (stopper.current) { cancelledAway.current = true; stopper.current.abort(); }
      } else if (cancelledAway.current) {
        cancelledAway.current = false;
        current.current.pushToast({ message: current.current.t.train.background });
      }
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  /** The user decided (saved or discarded): stop autosaving this workspace and forget the autosave. */
  async function leaveWith(go: () => void) {
    await autosaver.current?.reset();
    autosaver.current?.dispose();
    await deleteAutosave(sessionKey.current);
    go();
  }

  /** Runs `leave` now, or after asking to save when there are unsaved changes. */
  const guard = (run: () => void, needsClick = false) => (dirty ? setPendingLeave({ run, needsClick }) : run());
  async function openAnother() {
    const r = await pickProject(t.project, enabledProjectTypes());
    if (!r) return;
    if ('error' in r) pushToast({ message: r.error }); // FR-PRJ-006: the current project stays as it is
    else void leaveWith(() => onOpen(r.opened));
  }
  const importing = Object.values(importState).some((p) => p.done < p.total);
  const classMeta: ClassMeta[] | null = model && !training
    // Every model output keeps a label: a class deleted after training keeps its trained name (and the model goes stale).
    ? model.classIds.map((id) => {
        const c = project.classes.find((x) => x.id === id) ?? trainedProject.current?.classes.find((x) => x.id === id);
        return { id, name: c?.name ?? '?', color: c?.color ?? 1 };
      })
    : null;

  // Phone stepper (UI-SPEC §4.7). ③ needs a model; it falls back to ② when the model goes away.
  const previewLocked = !model;
  useEffect(() => { if (previewLocked && step === 3) setStep(2); }, [previewLocked, step]);
  const goTo = (s: Step) => { setCaptureFor(null); setStep(s); window.scrollTo({ top: 0 }); };
  const shown = (s: Step) => (step === s ? 'max-md:motion-safe:animate-[step-in_var(--dur-slow)_var(--ease-out)_backwards] max-md:motion-reduce:animate-[fade-in_var(--dur-base)_backwards]' : 'max-md:hidden');

  return (
    <div className="relative min-h-full flex flex-col">
      <TopBar title={<ProjectName name={name} dirty={dirty} disabled={training || !!opening}
        onRename={(n) => { setName(n); target.current = undefined; /* the old file handle would put its own name back on save */ }} />}
        leading={<IconButton label={t.workspace.back} onClick={() => guard(() => leaveWith(onExit))}><BackIcon /></IconButton>}
        action={<ProjectMenu disabled={training || !!opening} actions={{
          onNew: () => guard(() => leaveWith(onExit)),
          onOpen: () => guard(openAnother, true),
          onSave: () => { void save(false); },
          onSaveAs: () => { void save(true); },
          onExport: classMeta ? () => setExportOpen(true) : null,
        }} />} />
      {opening && (
        <div role="status" className="absolute inset-x-0 top-12 bottom-0 z-20 grid place-items-center bg-canvas/85">
          <div className="w-[min(360px,calc(100vw-32px))] text-center">
            <p className="text-soft">{fmt(t.project.opening, { done: opening.done, total: opening.total || '…' })}</p>
            <div className="mt-3 h-1 rounded-full bg-raised overflow-hidden" aria-hidden="true">
              <div className="h-full bg-accent origin-left transition-transform duration-[var(--dur-base)]" style={{ transform: `scaleX(${opening.total ? opening.done / opening.total : 0})` }} />
            </div>
          </div>
        </div>
      )}
      {base !== 'ready' && (
        // Overlaid under the top bar: in the flow it would push the viewport-height columns into a page scroll.
        <p role="status" className={`absolute top-12 inset-x-0 z-10 px-4 sm:px-6 py-2 bg-canvas/90 text-[13px] ${base === 'error' ? 'text-danger' : 'text-muted'}`}>
          {base === 'error' ? t.workspace.baseFailed : t.workspace.loadingBase}
        </p>
      )}
      <Stepper step={step} done={[trainingReadiness(project).ok, status === 'current' && !training]} previewLocked={previewLocked} onStep={goTo} />
      {/* ≥1024px: a data-flow diagram (UI-SPEC §4.1, #18): classes → Training → Preview, the right two columns
          sticky and vertically centred, joined by FlowConnectors. 768–1023px: classes | Training above Preview.
          < 768px: one step at a time. */}
      <main ref={mainRef} className={`relative flex-1 w-full p-3 sm:p-6 lg:px-10 lg:py-0 grid gap-3 sm:gap-4 lg:gap-x-12 xl:gap-x-20 2xl:gap-x-28 lg:justify-center items-start
        grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:max-lg:grid-rows-[auto_1fr] lg:grid-cols-[minmax(300px,440px)_minmax(220px,280px)_minmax(300px,420px)]`}>
        <FlowConnectors container={mainRef} classes={project.classes} training={training}
          trained={!training && status === 'current'} />
        <div className={`relative grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 md:max-lg:row-span-2 lg:py-6 lg:min-h-[calc(100dvh-48px)] lg:content-center ${shown(1)}`}>
          {project.classes.map((c) => (
            <ClassCard key={c.id} cls={c} disabled={base !== 'ready' || training} progress={importState[c.id]} onFiles={(f) => addFiles(c.id, f)}
              captureOpen={captureFor === c.id}
              onToggleCapture={() => setCaptureFor((id) => (id === c.id ? null : c.id))}
              onCapture={captureInto(c.id)} detect={detect}
              audio={type === 'audio' ? { onSamples: (specs) => captureAudio(c.id, specs) } : undefined}
              onCameraLost={() => { setCaptureFor(null); pushToast({ message: type === 'audio' ? t.audio.lost : t.webcam.lost }); }}
              onRotated={() => pushToast({ message: t.webcam.rotated })}
              actions={{
                checkName: (input) => ops.checkClassName(input, project.classes, c.id),
                onRename: (name) => update((p) => ops.renameClass(p, c.id, name)),
                onToggleEnabled: () => update((p) => ops.toggleEnabled(p, c.id)),
                onClearAll: () => setConfirmClear(c.id),
                onDelete: () => deleteClass(c.id),
                onViewAll: () => setDrawerFor(c.id),
                onDownloadPack: () => void downloadPack(c.id),
                onShowReport: () => showReport(c.id),
              }} />
          ))}
          <button type="button" disabled={training} onClick={() => update((p) => ops.addClass(p, className))}
            className="flex items-center justify-center gap-2 min-h-14 rounded-md border border-dashed border-[var(--line)] text-muted hover:text-fg hover:bg-tint/5 press disabled:opacity-40">
            <PlusIcon className="size-4" /> {t.classCard.addClass}
          </button>
          {ops.tooManyClasses(project) && <p role="status" className="text-[13px] text-soft pl-3 border-l-2 border-accent">{t.classCard.tooMany}</p>}
          <NextStep label={t.stepper.nextTrain} onClick={() => goTo(2)} />
        </div>
        <div data-flow-scroll className={`relative md:max-lg:col-start-2 lg:sticky lg:top-12 lg:h-[calc(100dvh-48px)] lg:flex lg:flex-col lg:overflow-y-auto lg:py-6 lg:px-8 lg:-mx-8 ${shown(2)}`}>
          <div className="grid gap-3 lg:my-auto">
          <TrainPanel readiness={trainingReadiness(project)} state={train} canStart={base === 'ready' && !importing && pendingFrames === 0}
            onTrain={onTrain} onStop={() => stopper.current?.abort()}
            settings={settings} defaults={DEFAULT_SETTINGS[type]} onSettings={setSettings}
            reducedBatch={(() => { const b = effectiveBatchSize(settings.batchSize, trainingSampleCount(project)); return b.reduced ? b.batchSize : null; })()}
            modelStatus={status} canTryWasm={backend !== 'wasm'} onTryWasm={onTryWasm}
            hasModel={!!model} onInsights={model?.report ? () => setInsightsOpen(true) : null}
            slow={slowTrainingWarning(project, isAndroid())} />
          {!previewLocked && !training && <NextStep label={t.stepper.nextPreview} onClick={() => goTo(3)} primary={status === 'current'} />}
          </div>
        </div>
        <div data-flow-scroll className={`relative md:max-lg:col-start-2 lg:sticky lg:top-12 lg:h-[calc(100dvh-48px)] lg:flex lg:flex-col lg:overflow-y-auto lg:py-6 lg:px-8 lg:-mx-8 ${shown(3)}`}>
          <div className="lg:my-auto">
          {/* On a phone the preview is off-screen outside step ③: keep its camera closed there too. */}
          <PreviewPanel classes={classMeta} classify={classify} classifyAudio={type === 'audio' ? classifyAudio : undefined} cameraBusy={captureFor !== null || (narrow && step !== 3)} onExport={() => setExportOpen(true)} />
          </div>
        </div>
      </main>

      <ExportDialog open={exportOpen} type={type} onClose={() => setExportOpen(false)}
        stale={status === 'stale'}
        build={() => {
          const e = extractor.current, m = modelRef.current;
          if (!e || !m || !classMeta) return Promise.reject(new Error('no model'));
          return e.exportPackage(m, classMeta.map((c) => c.name));
        }} />

      <UnsavedDialog open={!!pendingLeave} name={name}
        onSave={async () => {
          const leave = pendingLeave;
          setPendingLeave(null);
          if (!leave || !(await save(false))) return;
          if (leave.needsClick) pushToast({ message: t.project.savedReopen }); else leave.run();
        }}
        onDiscard={() => { const leave = pendingLeave; setPendingLeave(null); leave?.run(); }}
        onCancel={() => setPendingLeave(null)} />

      <ModelInsights open={insightsOpen && !!model?.report} report={model?.report ?? null} classes={classMeta ?? []} onClose={() => setInsightsOpen(false)} />

      <ImportReportDialog open={!!report} title={fmt(t.importReport.title, { name: report?.className ?? '' })}
        rows={(report?.rows ?? []).map((r) => ({ name: r.name, reason: t.importReport[r.reason] }))} onClose={() => setReport(null)} />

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

/** Tap the project name to rename it (Android has no Save-as dialog to name it). Same rules as a class name (ClassCard):
 * Enter/blur saves, Esc cancels, empty keeps the old name. */
function ProjectName({ name, dirty, disabled, onRename }: { name: string; dirty: boolean; disabled: boolean; onRename: (n: string) => void }) {
  const { t } = useI18n();
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false); // Esc unmounts the input, which fires blur: that blur must not save
  useEffect(() => { if (disabled) setDraft(null); }, [disabled]);
  const commit = () => {
    if (cancelled.current) return;
    const n = draft?.trim();
    if (n && n !== name) onRename(n);
    setDraft(null);
  };
  if (draft === null) {
    return (
      <button type="button" disabled={disabled} onClick={() => { cancelled.current = false; setDraft(name); }} title={t.project.rename}
        className="max-w-full min-h-11 px-1 -mx-1 rounded-xs text-left truncate hover:bg-tint/5 disabled:hover:bg-transparent">
        {dirty ? `${name} •` : name}
      </button>
    );
  }
  return (
    <input autoFocus value={draft} aria-label={t.project.nameLabel} onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') { e.stopPropagation(); cancelled.current = true; setDraft(null); }
      }}
      className="w-full min-h-11 px-2 rounded-xs bg-raised outline-none ring-[1.5px] ring-ring/60" />
  );
}
