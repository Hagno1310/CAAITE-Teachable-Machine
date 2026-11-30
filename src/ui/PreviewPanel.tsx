import { useEffect, useRef, useState } from 'react';
import { smoothTowards } from '../core/smoothing';
import { CameraView } from './CameraView';
import { useI18n } from './i18n/I18nProvider';
import type { Keypoint } from '../core/project';
import { classColor, grabFrame, IMAGE_ACCEPT, imageFileToCanvas, thumbnail } from './imageInput';
import { PersonOverlay, type Person } from './KeypointsOverlay';
import { useCamera } from './useCamera';
import { MicState, pushFrame, Spectrogram } from './AudioCapture';
import { useMicrophone } from './useMicrophone';
import { SPECTROGRAM_SIZE, SPEECH } from '../core/speech';

export type ClassMeta = { id: string; name: string; color: number };
type Source = 'webcam' | 'file';
const PREDICT_INTERVAL_MS = 1000 / 15;

/** Confidences in `classes` order; Pose also returns the detected person (null: nobody in the frame). */
export type Classify = (frame: HTMLCanvasElement) => Promise<{ values: number[]; keypoints?: Keypoint[] | null }>;

/** Preview (UI-SPEC §4.6). `classify` returns confidences in `classes` order; null classes = no model yet. */
export function PreviewPanel({ classes, classify, classifyAudio, cameraBusy, onExport }: {
  classes: ClassMeta[] | null;
  classify: Classify;
  /** Audio projects (#14): the live microphone replaces webcam/file. */
  classifyAudio?: (spectrogram: Float32Array) => Promise<number[]>;
  /** A class card is capturing: one camera opener at a time (exclusive on Android). */
  cameraBusy: boolean;
  onExport: () => void;
}) {
  const { t } = useI18n();
  const [source, setSource] = useState<Source>('webcam');
  const [cameraOn, setCameraOn] = useState(true);
  const hasModel = !!classes;

  return (
    <section aria-labelledby="preview-title" data-flow="preview" className={`bg-surface rounded-md hairline shadow-panel p-4 sm:p-5`}>
      <div className="flex items-center gap-3 min-h-11">
        <h2 id="preview-title" className="text-base font-[450]">{t.preview.title}</h2>
        {hasModel && (
          <button type="button" onClick={onExport} className="max-md:hidden ml-auto min-h-11 px-4 rounded-pill bg-cta text-on-cta press">{t.export.open}</button>
        )}
      </div>
      {!hasModel ? (
        <p className="mt-3 text-muted leading-[1.45]">{t.preview.noModel}</p>
      ) : classifyAudio ? (
        <>
          {cameraBusy ? <p className="mt-4 text-muted leading-[1.45]">{t.preview.cameraInCapture}</p>
            : <AudioPreview classes={classes} classify={classifyAudio} on={cameraOn} onToggle={() => setCameraOn((v) => !v)} />}
          <button type="button" onClick={onExport} className="md:hidden mt-5 w-full min-h-12 rounded-pill bg-cta text-on-cta press">{t.export.open}</button>
        </>
      ) : (
        <>
          <div role="radiogroup" aria-label={t.preview.source} className="mt-4 inline-grid grid-cols-2 gap-1 p-1 rounded-pill bg-raised">
            {(['webcam', 'file'] as const).map((s) => (
              <button key={s} type="button" role="radio" aria-checked={source === s} onClick={() => setSource(s)}
                className={`min-h-11 px-4 rounded-[7px] transition-colors duration-[var(--dur-fast)] ${source === s ? 'bg-cta text-on-cta' : 'text-muted hover:text-fg'}`}>
                {s === 'webcam' ? t.preview.sourceWebcam : t.preview.sourceFile}
              </button>
            ))}
          </div>
          {source === 'webcam'
            ? cameraBusy
              ? <p className="mt-4 text-muted leading-[1.45]">{t.preview.cameraInCapture}</p>
              : <WebcamPreview classes={classes} classify={classify} on={cameraOn} onToggle={() => setCameraOn((v) => !v)} />
            : <FilePreview classes={classes} classify={classify} />}
          {/* Phones: at the end of the panel, in the flow: a pinned button covered the results (UI-SPEC §4.7). */}
          <button type="button" onClick={onExport} className="md:hidden mt-5 w-full min-h-12 rounded-pill bg-cta text-on-cta press">{t.export.open}</button>
        </>
      )}
    </section>
  );
}

function WebcamPreview({ classes, classify, on, onToggle }: { classes: ClassMeta[]; classify: Classify; on: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  const [flip, setFlip] = useState(true);
  const [shown, setShown] = useState<number[]>([]);
  const [person, setPerson] = useState<Person>(undefined);
  const cam = useCamera(on);
  const live = on && cam.status.kind === 'live';
  const run = useRef(classify);
  run.current = classify;

  // Predict ~15×/s (NFR-PERF-004) rather than flat out: an unthrottled loop starves the GPU and drops UI frames
  // (measured 49.6 fps on Intel UHD). Bars ease towards the latest result every frame (FR-PRV-003).
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    let inflight = false;
    let nextAt = 0;
    let target: number[] = [];
    let current: number[] = [];
    const loop = () => {
      const v = cam.videoRef.current;
      const now = performance.now();
      if (!inflight && now >= nextAt && v && v.videoWidth > 0) {
        inflight = true;
        // Scheduled against target times, not "≥ 66.7 ms since the last start": rAF ticks every 16.7 ms, so the latter
        // waited 83 ms most of the time (≈ 12/s instead of 15/s, NFR-PERF-004).
        nextAt = Math.max(nextAt + PREDICT_INTERVAL_MS, now - PREDICT_INTERVAL_MS);
        run.current(grabFrame(v, flip)).then((p) => { target = p.values; setPerson(p.keypoints); }, () => {}).finally(() => { inflight = false; });
      }
      if (target.length) {
        const next = smoothTowards(current, target);
        if (next.some((x, i) => Math.abs(x - (current[i] ?? -1)) > 0.001)) { current = next; setShown(next); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [live, flip, cam.videoRef]);

  return (
    <div className="mt-4">
      <button type="button" onClick={onToggle} aria-pressed={on}
        className="mb-3 min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 press">
        {on ? t.preview.cameraOff : t.preview.cameraOn}
      </button>
      {on ? <CameraView cam={cam} flip={flip} onFlip={() => setFlip((f) => !f)} overlay={<PersonOverlay person={person} color={topColor(classes, shown)} />} /> : <p className="text-muted">{t.preview.cameraIsOff}</p>}
      {live && shown.length === classes.length && <Bars classes={classes} values={shown} />}
    </div>
  );
}

/** Live microphone (FR-PRV-002, Audio): like speech-commands listen() with overlapFactor 0.5 — a prediction every
 *  22 frames on the last 43, zero-padded at the front until the first second has been heard. */
function AudioPreview({ classes, classify, on, onToggle }: { classes: ClassMeta[]; classify: (s: Float32Array) => Promise<number[]>; on: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  const [shown, setShown] = useState<number[]>([]);
  const frames = useRef<Float32Array[]>([]);
  const since = useRef(0);
  const busy = useRef(false);
  const run = useRef(classify);
  run.current = classify;
  const mic = useMicrophone(on, (frame) => {
    pushFrame(frames, frame, SPEECH.frames * 2);
    if (++since.current < STEP_FRAMES || busy.current) return;
    since.current = 0;
    const last = frames.current.slice(-SPEECH.frames);
    const spec = new Float32Array(SPECTROGRAM_SIZE);
    last.forEach((f, i) => spec.set(f, (SPEECH.frames - last.length + i) * SPEECH.bins));
    busy.current = true;
    run.current(spec).then(setShown, () => {}).finally(() => { busy.current = false; });
  });
  return (
    <div className="mt-4">
      <button type="button" onClick={onToggle} aria-pressed={on} className="mb-3 min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 press">
        {on ? t.audio.micOff : t.audio.micOn}
      </button>
      {on ? (
        <div className="relative max-w-[360px]">
          <Spectrogram frames={frames} label={t.audio.spectrogram} />
          <MicState status={mic.status} retry={mic.retry} />
        </div>
      ) : <p className="text-muted">{t.audio.micIsOff}</p>}
      {on && mic.status.kind === 'live' && shown.length === classes.length && <Bars classes={classes} values={shown} />}
    </div>
  );
}
const STEP_FRAMES = Math.round(SPEECH.frames * (1 - 0.5)); // overlapFactor 0.5 → 22 frames

function FilePreview({ classes, classify }: { classes: ClassMeta[]; classify: Classify }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; error: boolean; image?: string; values?: number[]; keypoints?: Keypoint[] | null }>({ busy: false, error: false });

  async function onFile(file: File) {
    setState((s) => ({ ...s, busy: true, error: false }));
    try {
      const canvas = await imageFileToCanvas(file);
      if (!canvas) throw new Error('unsupported');
      setState({ busy: false, error: false, image: thumbnail(canvas), ...(await classify(canvas)) });
    } catch {
      setState((s) => ({ ...s, busy: false, error: true }));
    }
  }

  return (
    <>
      <button type="button" disabled={state.busy} onClick={() => input.current?.click()}
        className="mt-4 min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 press disabled:opacity-40">
        {t.preview.chooseFile}
      </button>
      <input ref={input} type="file" accept={IMAGE_ACCEPT} hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
      {state.error && <p role="alert" className="mt-3 text-danger">{t.preview.badFile}</p>}
      {state.image && state.values?.length === classes.length && (
        <div className="mt-4 flex flex-wrap gap-4 items-start">
          <div className="relative size-28 shrink-0 overflow-hidden rounded-sm">
            <img src={state.image} alt={t.preview.inputAlt} width={112} height={112} className="size-full object-cover bg-raised" />
            <PersonOverlay person={state.keypoints} color={topColor(classes, state.values)} small />
          </div>
          <div className="flex-1 min-w-[220px]"><Bars classes={classes} values={state.values} /></div>
        </div>
      )}
    </>
  );
}

/** Keypoints colour in preview: the class the model currently picks (accent until there are confidences). */
const topColor = (classes: ClassMeta[], values: number[] | undefined) =>
  values?.length ? classColor(classes[values.indexOf(Math.max(...values))]?.color ?? 1) : 'var(--color-accent)';

function Bars({ classes, values }: { classes: ClassMeta[]; values: number[] }) {
  const { t } = useI18n();
  return (
    <div className="mt-3">
      <h3 className="text-muted text-[13px] mb-2">{t.preview.output}</h3>
      <ul className="space-y-2">
        {classes.map((c, i) => {
          const v = Math.min(1, Math.max(0, values[i]));
          return (
            <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_minmax(64px,2fr)_3rem] items-center gap-3 min-h-8" data-testid="confidence">
              <span className="flex items-center gap-2 truncate">
                <span className="size-2 rounded-full shrink-0" style={{ background: classColor(c.color) }} aria-hidden="true" />
                <span className="truncate">{c.name}</span>
              </span>
              <span className="h-2 rounded-pill bg-raised overflow-hidden" aria-hidden="true">
                <span className="block h-full origin-left" style={{ background: classColor(c.color), transform: `scaleX(${v})` }} />
              </span>
              <span className="text-right tabular-nums text-soft">{Math.round(v * 100)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
