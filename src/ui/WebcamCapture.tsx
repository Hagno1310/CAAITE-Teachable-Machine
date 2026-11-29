import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { defaultRecordSettings, IDLE, press, release, tick, type RecordSettings, type RecorderState } from '../core/recorder';
import { isAndroid } from './camera';
import { CameraView } from './CameraView';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { SettingsIcon } from './icons';
import type { Keypoint } from '../core/project';
import { grabFrame } from './imageInput';
import { PersonOverlay, type Person } from './KeypointsOverlay';
import { useCamera } from './useCamera';

/** Pose detection between captures: ~10/s keeps the keypoints live; skipped while recording (spike #1: 12 fps). */
const DETECT_INTERVAL_MS = 100;

/** Capture frame inside a class card (UI-SPEC §4.4). Each captured frame is handed to `onCapture`, awaited before the next. */
export function WebcamCapture({ disabled, onCapture, onLost, onRotated, wide = false, detect, color }: {
  disabled: boolean;
  /** Inside the phone bottom sheet: use the full width. */
  wide?: boolean;
  /** Pose resolves the detected person (null: nobody, the frame was not added); Image resolves nothing. */
  onCapture: (frame: HTMLCanvasElement) => Promise<Person>;
  /** Pose: finds the person between captures, so the keypoints show before recording starts (FR-PRV-005). */
  detect?: (frame: HTMLCanvasElement) => Promise<Keypoint[] | null>;
  /** Keypoints colour (the class colour). */
  color?: string;
  onLost: () => void;
  /** Recording was stopped by a rotation (FR-SMP-009). */
  onRotated: () => void;
}) {
  const { t } = useI18n();
  const [settings, setSettings] = useState<RecordSettings>(() => defaultRecordSettings(isAndroid()));
  const [flip, setFlip] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [rec, setRec] = useState<{ phase: RecorderState['phase']; countdown?: number }>({ phase: 'idle' });
  const recorder = useRef<RecorderState>(IDLE);
  const busy = useRef(false);
  const cfg = useRef(settings);
  cfg.current = settings;
  const capture = useRef(onCapture); // latest callback without restarting the loop
  capture.current = onCapture;
  const rotated = useRef(onRotated);
  rotated.current = onRotated;
  const flipRef = useRef(flip); // flipping mid-recording must not restart (and so stop) the loop
  flipRef.current = flip;
  const detectRef = useRef(detect);
  detectRef.current = detect;
  const [person, setPerson] = useState<Person>(undefined);

  const cam = useCamera(true, () => { recorder.current = IDLE; setRec({ phase: 'idle' }); onLost(); });
  const live = cam.status.kind === 'live';

  // Recorder loop: drives the pure state machine from rAF and captures when it says so.
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    let lastDetect = 0;
    const loop = () => {
      const now = performance.now();
      const r = tick(recorder.current, cfg.current, now);
      recorder.current = r.state;
      setRec((prev) => (prev.phase === r.state.phase && prev.countdown === r.countdown ? prev : { phase: r.state.phase, countdown: r.countdown }));
      const v = cam.videoRef.current;
      if (r.capture && !busy.current && v && v.videoWidth > 0) {
        busy.current = true;
        capture.current(grabFrame(v, flipRef.current)).then((k) => { if (k !== undefined) setPerson(k); }).finally(() => { busy.current = false; });
      } else if (detectRef.current && r.state.phase !== 'recording' && !busy.current && v && v.videoWidth > 0 && now - lastDetect >= DETECT_INTERVAL_MS) {
        // While recording, each capture already returns the person: a second PoseNet pass would halve the sample rate.
        busy.current = true;
        lastDetect = now;
        detectRef.current(grabFrame(v, flipRef.current)).then(setPerson, () => {}).finally(() => { busy.current = false; });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); recorder.current = IDLE; };
  }, [live, cam.videoRef]);

  // FR-DEV-004: rotating stops recording (the samples taken so far stay).
  useEffect(() => {
    const stop = () => {
      if (recorder.current.phase === 'idle') return;
      recorder.current = IDLE;
      rotated.current();
    };
    screen.orientation?.addEventListener('change', stop);
    return () => screen.orientation?.removeEventListener('change', stop);
  }, []);

  // Training starts (or the card gets disabled): stop recording immediately.
  useEffect(() => { if (disabled) recorder.current = IDLE; }, [disabled]);

  const down = () => { if (!disabled && live) recorder.current = press(recorder.current, cfg.current, performance.now()); };
  const up = () => { recorder.current = release(recorder.current, cfg.current); };
  const onKey = (e: KeyboardEvent, isDown: boolean) => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (isDown && !e.repeat) down();
    if (!isDown) up();
  };

  const label = rec.phase === 'countdown' ? fmt(t.webcam.startsIn, { n: rec.countdown ?? 0 })
    : rec.phase === 'recording' ? (settings.holdToRecord ? t.webcam.recording : t.webcam.stop)
    : settings.holdToRecord ? t.webcam.hold : fmt(t.webcam.recordFor, { n: settings.durationSec });

  return (
    <div className={`mt-4 ${wide ? '' : 'max-w-[360px]'} motion-safe:animate-rise`}>
      <CameraView cam={cam} flip={flip} recording={rec.phase === 'recording'} onFlip={() => setFlip((f) => !f)}
        overlay={<PersonOverlay person={person} color={color ?? 'var(--color-accent)'} />} />

      {live && (
        <>
          <button type="button" disabled={disabled}
            onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); down(); }}
            onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}
            onKeyDown={(e) => onKey(e, true)} onKeyUp={(e) => onKey(e, false)}
            aria-pressed={rec.phase === 'recording'}
            className={`mt-3 w-full min-h-11 px-5 rounded-pill press select-none touch-none disabled:opacity-40
              ${rec.phase === 'recording' ? 'bg-danger/15 text-danger' : 'bg-cta text-on-cta'}`}>
            {label}
          </button>

          <button type="button" onClick={() => setShowSettings((s) => !s)} aria-expanded={showSettings}
            className="mt-2 inline-flex items-center gap-2 min-h-11 px-2 text-muted hover:text-fg"><SettingsIcon className="size-4" /> {t.webcam.settings}</button>
          {showSettings && (
            <div className="mt-1 grid grid-cols-2 gap-3 p-3 rounded-sm bg-raised motion-safe:animate-rise">
              <NumberField label={t.webcam.fps} value={settings.fps} min={1} max={30} onChange={(fps) => setSettings((s) => ({ ...s, fps }))} />
              <label className="col-span-2 flex items-center gap-3 min-h-11 cursor-pointer">
                <input type="checkbox" checked={settings.holdToRecord} className="size-5 accent-accent"
                  onChange={(e) => setSettings((s) => ({ ...s, holdToRecord: e.target.checked }))} />
                {t.webcam.holdMode}
              </label>
              {!settings.holdToRecord && (
                <>
                  <NumberField label={t.webcam.delay} value={settings.delaySec} min={0} max={10} onChange={(delaySec) => setSettings((s) => ({ ...s, delaySec }))} />
                  <NumberField label={t.webcam.duration} value={settings.durationSec} min={1} max={30} onChange={(durationSec) => setSettings((s) => ({ ...s, durationSec }))} />
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="grid gap-1 text-[13px] text-muted">
      {label}
      <input type="number" inputMode="numeric" value={value} min={min} max={max}
        onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }}
        className="min-h-11 px-3 rounded-xs bg-surface hairline text-fg text-sm tabular-nums" />
    </label>
  );
}
