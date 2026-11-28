import { useRef, useState, type DragEvent } from 'react';
import type { ClassDef } from '../core/project';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { CameraIcon } from './icons';
import { classColor, IMAGE_ACCEPT } from './imageInput';
import { WebcamCapture } from './WebcamCapture';

const STRIP = 16; // enough to fill the widest card in one row

export type ImportProgress = { done: number; total: number; skipped: number };

export function ClassCard({ cls, disabled, progress, onFiles, captureOpen, onToggleCapture, onCapture, onCameraLost }: {
  cls: ClassDef;
  disabled: boolean;
  progress?: ImportProgress;
  onFiles: (files: File[]) => void;
  captureOpen: boolean;
  onToggleCapture: () => void;
  onCapture: (frame: HTMLCanvasElement) => Promise<void>;
  onCameraLost: () => void;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const busy = !!progress && progress.done < progress.total;
  const recent = cls.samples.slice(-STRIP).reverse(); // newest first; the header carries the total count

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (!disabled && !busy) onFiles([...e.dataTransfer.files]); // one import per class at a time
  };

  return (
    <section
      aria-label={cls.name}
      onDragOver={(e) => { e.preventDefault(); if (!disabled && !busy) setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className={`relative bg-graphite rounded-md hairline shadow-card p-4 sm:p-5 ${dragOver ? 'outline-2 outline-dashed outline-signal-blue outline-offset-[-2px]' : ''}`}
    >
      <header className="flex items-center gap-2 min-h-11">
        <span className="size-2 rounded-full shrink-0" style={{ background: classColor(cls.color) }} aria-hidden="true" />
        <h3 className="text-base font-[450] truncate">{cls.name}</h3>
        <span className="ml-auto text-fog tabular-nums">{fmt(t.classCard.samples, { n: cls.samples.length })}</span>
      </header>

      {/* Fixed-height, single-row strip: new samples never push the camera frame below it down while recording. */}
      {cls.samples.length === 0 ? (
        <p className="mt-3 h-12 flex items-center px-3 rounded-xs border border-dashed border-[var(--line)] text-[13px] leading-[1.4] text-fog line-clamp-2">
          {t.classCard.empty}
        </p>
      ) : (
        <ul className="mt-3 h-12 flex gap-1 overflow-hidden [mask-image:linear-gradient(to_right,#000_85%,transparent)]"
          aria-label={fmt(t.classCard.samples, { n: cls.samples.length })}>
          {recent.map((s) => (
            <li key={s.id} className="shrink-0 motion-safe:animate-[pop_var(--dur-base)_var(--ease-out)_both]">
              <img src={s.thumb} alt="" width={48} height={48} className="size-12 rounded-xs object-cover bg-charcoal" />
            </li>
          ))}
        </ul>
      )}

      {captureOpen && <WebcamCapture disabled={disabled} onCapture={onCapture} onLost={onCameraLost} />}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={disabled && !captureOpen} onClick={onToggleCapture} aria-expanded={captureOpen}
          className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-pill press disabled:opacity-40 disabled:pointer-events-none
            ${captureOpen ? 'bg-signal-blue/15 text-arc-blue' : 'bg-white/5 hover:bg-white/10 text-snow'}`}>
          <CameraIcon className="size-4" />
          {captureOpen ? t.webcam.close : t.webcam.open}
        </button>
        <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}
          className="min-h-11 px-4 rounded-pill bg-white/5 hover:bg-white/10 text-snow press disabled:opacity-40 disabled:pointer-events-none">
          {t.classCard.upload}
        </button>
        <input ref={input} type="file" multiple accept={IMAGE_ACCEPT} hidden
          onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <span role="status" aria-live="polite" className="text-fog">
          {busy && fmt(t.classCard.processing, { done: progress.done, total: progress.total })}
          {!busy && !!progress?.skipped && <span className="text-coral">{fmt(t.classCard.skipped, { n: progress.skipped })}</span>}
        </span>
      </div>
      {dragOver && <p className="absolute inset-0 grid place-items-center rounded-md bg-void/70 text-snow pointer-events-none">{t.classCard.dropHint}</p>}
    </section>
  );
}
