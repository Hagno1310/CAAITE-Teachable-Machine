import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { NameCheck } from '../core/classes';
import type { ClassDef, Keypoint } from '../core/project';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { AudioIcon, CameraIcon, MoreIcon } from './icons';
import { AudioCapture } from './AudioCapture';
import { AUDIO_MIN } from '../core/training';
import { classColor, SAMPLE_ACCEPT } from './imageInput';
import { CaptureSheet } from './Modal';
import { NARROW, useMediaQuery } from './useMediaQuery';
import { WebcamCapture } from './WebcamCapture';
import type { Person } from './KeypointsOverlay';

const STRIP = 16; // enough to fill the widest card in one row

export type SkipReason = 'unsupported' | 'undecodable' | 'noPerson' | 'notAudioPack' | 'nested' | 'packCorrupt' | 'packUnsafe' | 'packTooLarge';
export type ImportProgress = { done: number; total: number; added: number; skipped: { name: string; reason: SkipReason }[] };

export type ClassActions = {
  checkName: (input: string) => NameCheck;
  onRename: (name: string) => void;
  onToggleEnabled: () => void;
  onClearAll: () => void;
  onDelete: () => void;
  onViewAll: () => void;
  onDownloadPack: () => void;
  onShowReport: () => void;
};

export function ClassCard({ cls, disabled, progress, onFiles, captureOpen, onToggleCapture, onCapture, detect, audio, onCameraLost, onRotated, actions }: {
  cls: ClassDef;
  disabled: boolean;
  progress?: ImportProgress;
  onFiles: (files: File[]) => void;
  captureOpen: boolean;
  onToggleCapture: () => void;
  onCapture: (frame: HTMLCanvasElement) => Promise<Person>;
  detect?: (frame: HTMLCanvasElement) => Promise<Keypoint[] | null>;
  /** Audio projects (#14): record from the microphone instead of the webcam; packs only (FR-SMP-013). */
  audio?: { onSamples: (spectrograms: Float32Array[]) => void };
  onCameraLost: () => void;
  onRotated: () => void;
  actions: ClassActions;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const busy = !!progress && progress.done < progress.total;
  const narrow = useMediaQuery(NARROW);
  const recent = cls.samples.slice(-STRIP).reverse(); // newest first; the header carries the total count

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (!disabled && !busy) onFiles([...e.dataTransfer.files]); // one import per class at a time
  };

  return (
    <section
      aria-label={cls.name}
      data-flow="class" data-class-id={cls.id}
      onDragOver={(e) => { e.preventDefault(); if (!disabled && !busy) setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className={`relative bg-surface rounded-md hairline shadow-card p-4 sm:p-5 ${dragOver ? 'outline-2 outline-dashed outline-accent outline-offset-[-2px]' : ''}`}
    >
      <header className="flex items-center gap-2 min-h-11">
        <span className={`size-2 rounded-full shrink-0 transition-opacity duration-[var(--dur-fast)] ${cls.enabled ? '' : 'opacity-40'}`} style={{ background: classColor(cls.color) }} aria-hidden="true" />
        <ClassName name={cls.name} disabled={disabled} checkName={actions.checkName} onRename={actions.onRename} />
        {!cls.enabled && <span className="shrink-0 px-1.5 py-0.5 rounded-xs hairline text-[12px] text-subtle">{t.classCard.disabled}</span>}
        <span className="ml-auto shrink-0 text-muted tabular-nums">{cls.background ? backgroundCount(cls.samples.length, t.audio) : fmt(t.classCard.samples, { n: cls.samples.length })}</span>
        <ClassMenu cls={cls} disabled={disabled} actions={actions} />
      </header>

      <div className={`transition-opacity duration-[var(--dur-fast)] ${cls.enabled ? '' : 'opacity-50'}`}>
        {/* Fixed-height, single-row strip: new samples never push the camera frame below it down while recording. */}
        {cls.samples.length === 0 ? (
          <p className="mt-3 h-12 flex items-center px-3 rounded-xs border border-dashed border-[var(--line)] text-[13px] leading-[1.4] text-muted line-clamp-2">
            {cls.background ? t.audio.backgroundHint : audio ? t.audio.empty : t.classCard.empty}
          </p>
        ) : (
          <button type="button" disabled={disabled} onClick={actions.onViewAll} aria-label={`${t.classCard.viewAll}: ${fmt(t.classCard.samples, { n: cls.samples.length })}`}
            className="mt-3 block w-full rounded-xs">
            {/* contain: the row of thumbnails must clip, never size the card (it widened the page on phones). */}
            <span className="h-12 flex gap-1 overflow-hidden [contain:inline-size] [mask-image:linear-gradient(to_right,#000_85%,transparent)]">
              {recent.map((s) => (
                <img key={s.id} src={s.thumb} alt="" width={48} height={48}
                  className="shrink-0 size-12 rounded-xs object-cover bg-raised motion-safe:animate-[pop_var(--dur-base)_var(--ease-out)_both]" />
              ))}
            </span>
          </button>
        )}
      </div>

      {captureOpen && (narrow
        // Phones: the camera needs a big frame, so capture opens as a 90% bottom sheet (UI-SPEC §4.7).
        ? <CaptureSheet title={cls.name} count={fmt(t.classCard.samples, { n: cls.samples.length })} closeLabel={audio ? t.audio.close : t.webcam.close} onClose={onToggleCapture}>
            {audio ? <AudioCapture wide disabled={disabled} onSamples={audio.onSamples} onLost={onCameraLost} />
              : <WebcamCapture wide disabled={disabled} onCapture={onCapture} detect={detect} color={classColor(cls.color)} onLost={onCameraLost} onRotated={onRotated} />}
          </CaptureSheet>
        : audio ? <AudioCapture disabled={disabled} onSamples={audio.onSamples} onLost={onCameraLost} />
          : <WebcamCapture disabled={disabled} onCapture={onCapture} detect={detect} color={classColor(cls.color)} onLost={onCameraLost} onRotated={onRotated} />)}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={disabled && !captureOpen} onClick={onToggleCapture} aria-expanded={captureOpen}
          className={`inline-flex items-center gap-2 min-h-11 px-4 rounded-pill press disabled:opacity-40 disabled:pointer-events-none
            ${captureOpen ? 'bg-accent/15 text-accent-soft' : 'bg-tint/5 hover:bg-tint/10 text-fg'}`}>
          {audio ? <AudioIcon className="size-4" /> : <CameraIcon className="size-4" />}
          {audio ? (captureOpen ? t.audio.close : t.audio.open) : captureOpen ? t.webcam.close : t.webcam.open}
        </button>
        <button type="button" disabled={disabled || busy} onClick={() => input.current?.click()}
          className="min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 text-fg press disabled:opacity-40 disabled:pointer-events-none">
          {audio ? t.audio.uploadPack : t.classCard.upload}
        </button>
        <input ref={input} type="file" multiple accept={audio ? '.zip,application/zip' : SAMPLE_ACCEPT} hidden
          onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
        <span role="status" aria-live="polite" className="text-muted">
          {busy && fmt(t.classCard.processing, { done: progress.done, total: progress.total })}
          {!busy && !!progress?.skipped.length && (
            // The last import's skipped files stay reachable after its toast is gone (FR-SMP-005).
            <button type="button" onClick={actions.onShowReport} className="min-h-11 text-soft underline underline-offset-4 decoration-[var(--line)] hover:text-fg">
              {fmt(t.importReport.skippedLink, { n: progress.skipped.length })}
            </button>
          )}
        </span>
      </div>
      {dragOver && <p className="absolute inset-0 grid place-items-center rounded-md bg-canvas/70 text-fg pointer-events-none">{t.classCard.dropHint}</p>}
    </section>
  );
}

/** FR-CLS-002/003: click to edit; Enter/blur saves, Esc cancels, empty keeps the old name, a duplicate stays open with an error. */
function ClassName({ name, disabled, checkName, onRename }: { name: string; disabled: boolean; checkName: ClassActions['checkName']; onRename: (n: string) => void }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [duplicate, setDuplicate] = useState(false);
  const cancelled = useRef(false); // Esc unmounts the input, which fires blur: that blur must not save

  useEffect(() => { if (disabled) setEditing(false); }, [disabled]);

  const commit = () => {
    if (cancelled.current) return;
    const r = checkName(draft);
    if (r.kind === 'duplicate') { setDuplicate(true); return; } // stays open with the error
    if (r.kind === 'ok' && r.name !== name) onRename(r.name);
    setEditing(false);
    setDuplicate(false);
  };

  if (!editing) {
    return (
      <button type="button" disabled={disabled} onClick={() => { cancelled.current = false; setDraft(name); setEditing(true); }} title={t.classCard.rename}
        className="min-w-0 min-h-11 -my-2 px-1 -mx-1 rounded-xs text-left text-base font-[450] truncate hover:bg-tint/5 disabled:hover:bg-transparent">
        <h3 className="truncate">{name}</h3>
      </button>
    );
  }
  return (
    <div className="relative min-w-0 flex-1">
      <input autoFocus value={draft} aria-label={t.classCard.nameLabel} aria-invalid={duplicate}
        aria-describedby={duplicate ? 'name-error' : undefined}
        onChange={(e) => { setDraft(e.target.value); setDuplicate(false); }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') { e.stopPropagation(); cancelled.current = true; setEditing(false); setDuplicate(false); }
        }}
        onBlur={commit}
        className={`w-full min-h-11 -my-2 px-2 rounded-xs bg-raised text-base font-[450] outline-none
          ${duplicate ? 'ring-[1.5px] ring-danger' : 'ring-[1.5px] ring-ring/60'}`} />
      {duplicate && <p id="name-error" role="alert" className="absolute left-0 top-full mt-2 z-10 px-2 py-1 rounded-xs bg-canvas text-[13px] text-danger shadow-panel">{t.classCard.duplicate}</p>}
    </div>
  );
}

function ClassMenu({ cls, disabled, actions }: { cls: ClassDef; disabled: boolean; actions: ClassActions }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const item = (label: string, run: () => void, danger = false, off = false) => (
    <li role="none">
      <button type="button" role="menuitem" disabled={off} onClick={() => { setOpen(false); run(); }}
        className={`w-full min-h-11 px-4 text-left hover:bg-tint/5 disabled:opacity-40 ${danger ? 'text-danger' : 'text-fg'}`}>{label}</button>
    </li>
  );

  return (
    <div ref={root} className="relative shrink-0">
      <button type="button" aria-label={`${t.classCard.menu}: ${cls.name}`} aria-haspopup="menu" aria-expanded={open} disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="grid place-items-center size-11 -my-2 -mr-2 rounded-pill text-muted hover:text-fg hover:bg-tint/5 press disabled:opacity-40">
        <MoreIcon />
      </button>
      {open && (
        <ul role="menu" className="absolute right-0 top-full mt-1 z-20 min-w-[200px] py-1 bg-surface rounded-md hairline shadow-panel motion-safe:animate-rise">
          {!cls.background && item(cls.enabled ? t.classCard.disable : t.classCard.enable, actions.onToggleEnabled)}
          {item(t.classCard.downloadPack, actions.onDownloadPack, false, cls.samples.length === 0)}
          {item(t.classCard.clearAll, actions.onClearAll, true, cls.samples.length === 0)}
          {!cls.background && item(t.classCard.delete, actions.onDelete, true)}
        </ul>
      )}
    </div>
  );
}

/** UI-SPEC: background noise counts seconds, with its progress towards the 20 needed ("12/20 giây"). */
function backgroundCount(n: number, tt: { seconds: string; secondsOf: string }) {
  return n < AUDIO_MIN.backgroundSeconds ? fmt(tt.secondsOf, { n, need: AUDIO_MIN.backgroundSeconds }) : fmt(tt.seconds, { n });
}
