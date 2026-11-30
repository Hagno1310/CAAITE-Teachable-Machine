import { useEffect, useRef, useState, type RefObject } from 'react';
import { splitChunks } from '../core/audio';
import { paintFrame, SPECTROGRAM_SIZE, SPEECH } from '../core/speech';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { useMicrophone, type MicStatus } from './useMicrophone';

/** Frames shown by the live spectrogram (~2 s). */
const VIEW_FRAMES = SPEECH.frames * 2;
const RECORD_FRAMES = SPEECH.frames * 5; // "Ghi 5 giây" (FR-SMP-011)

/** Live spectrogram (FR-SMP-011): newest frame on the right, low frequencies at the bottom. */
export function Spectrogram({ frames, label }: { frames: RefObject<Float32Array[]>; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = canvas.current?.getContext('2d');
      const list = frames.current ?? [];
      if (c) {
        const img = c.createImageData(VIEW_FRAMES, SPEECH.bins);
        const start = VIEW_FRAMES - list.length;
        for (let f = 0; f < list.length; f++) paintFrame(img.data, VIEW_FRAMES, start + f, list[f]);
        c.putImageData(img, 0, 0);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [frames]);
  return <canvas ref={canvas} width={VIEW_FRAMES} height={SPEECH.bins} role="img" aria-label={label} data-testid="spectrogram"
    className="block w-full h-40 rounded-md bg-raised [image-rendering:pixelated]" />;
}

/** Keeps the last `n` frames in `ref`. */
export const pushFrame = (ref: RefObject<Float32Array[]>, frame: Float32Array, n: number) => {
  const list = ref.current!;
  list.push(frame);
  if (list.length > n) list.splice(0, list.length - n);
};

/** Mic status overlay: permission, errors with retry (FR-DEV-001/002). */
export function MicState({ status, retry }: { status: MicStatus; retry: () => void }) {
  const { t } = useI18n();
  if (status.kind === 'requesting') return <p role="status" className="absolute inset-0 grid place-items-center p-4 text-center text-muted motion-safe:animate-pulse">{t.audio.requesting}</p>;
  if (status.kind !== 'error') return null;
  return (
    <div role="alert" className="absolute inset-0 grid place-content-center gap-3 p-4 text-center bg-raised rounded-md">
      <p className="text-soft leading-[1.45]">{t.audio[status.error]}</p>
      <button type="button" onClick={retry} className="justify-self-center min-h-11 px-5 rounded-pill bg-cta text-on-cta press">{t.webcam.retry}</button>
    </div>
  );
}

/**
 * Audio capture inside a class card (UI-SPEC §4.4, Audio): live spectrogram, "Ghi 5 giây", then confirm
 * "Tách thành N mẫu". Stopping early or losing the microphone keeps only the full seconds (FR-SMP-012).
 */
export function AudioCapture({ disabled, onSamples, onLost, wide = false }: {
  disabled: boolean;
  onSamples: (spectrograms: Float32Array[]) => void;
  onLost: () => void;
  wide?: boolean;
}) {
  const { t } = useI18n();
  const view = useRef<Float32Array[]>([]);
  const rec = useRef<Float32Array[] | null>(null);
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(0); // frames so far, in whole seconds
  const [review, setReview] = useState<{ chunks: Float32Array[]; interrupted: boolean } | null>(null);

  const finish = (interrupted: boolean) => {
    const frames = rec.current ?? [];
    rec.current = null;
    setRecording(false);
    setRecorded(0);
    const flat = new Float32Array(frames.length * SPEECH.bins);
    frames.forEach((f, i) => flat.set(f, i * SPEECH.bins));
    setReview({ chunks: splitChunks(flat, SPECTROGRAM_SIZE), interrupted });
  };
  const mic = useMicrophone(true, (frame) => {
    pushFrame(view, frame, VIEW_FRAMES);
    if (!rec.current) return;
    rec.current.push(frame);
    if (rec.current.length % SPEECH.frames === 0) setRecorded(rec.current.length);
    if (rec.current.length >= RECORD_FRAMES) finish(false);
  }, () => {
    // FR-SMP-012: the capture closes when the microphone is lost, so keep the whole seconds now instead of asking.
    if (rec.current) {
      const frames = rec.current;
      rec.current = null;
      const flat = new Float32Array(frames.length * SPEECH.bins);
      frames.forEach((f, i) => flat.set(f, i * SPEECH.bins));
      const chunks = splitChunks(flat, SPECTROGRAM_SIZE);
      if (chunks.length) onSamples(chunks);
    }
    onLost();
  });

  // Training starts (or the card gets disabled): stop recording, keep the full seconds.
  useEffect(() => { if (disabled && rec.current) finish(true); }, [disabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = mic.status.kind === 'live';
  return (
    <div className={`mt-4 ${wide ? '' : 'max-w-[360px]'} motion-safe:animate-rise`}>
      <div className={`relative ${recording ? 'outline-2 outline-accent rounded-md' : ''}`}>
        <Spectrogram frames={view} label={t.audio.spectrogram} />
        <MicState status={mic.status} retry={mic.retry} />
      </div>
      {live && !review && (
        <button type="button" disabled={disabled}
          onClick={() => { if (rec.current) finish(true); else { rec.current = []; setRecorded(0); setRecording(true); } }}
          className={`mt-3 w-full min-h-11 px-5 rounded-pill press disabled:opacity-40 ${recording ? 'bg-danger/15 text-danger' : 'bg-cta text-on-cta'}`}>
          {recording ? `${fmt(t.audio.recording, { n: Math.floor(recorded / SPEECH.frames) })} · ${t.audio.stop}` : t.audio.record}
        </button>
      )}
      {review && (
        <div className="mt-3 grid gap-2" role="group">
          {review.interrupted && review.chunks.length > 0 && <p role="status" className="text-[13px] text-muted">{fmt(t.audio.interrupted, { n: review.chunks.length })}</p>}
          {review.chunks.length === 0 && <p role="status" className="text-[13px] text-muted">{t.audio.tooShort}</p>}
          <div className="flex gap-2">
            {review.chunks.length > 0 && (
              <button type="button" disabled={disabled} onClick={() => { onSamples(review.chunks); setReview(null); }}
                className="flex-1 min-h-11 px-5 rounded-pill bg-cta text-on-cta press disabled:opacity-40">{fmt(t.audio.split, { n: review.chunks.length })}</button>
            )}
            <button type="button" onClick={() => setReview(null)} className="min-h-11 px-5 rounded-pill bg-tint/5 hover:bg-tint/10 press">{t.audio.discard}</button>
          </div>
        </div>
      )}
    </div>
  );
}
