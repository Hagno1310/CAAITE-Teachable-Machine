import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { CloseIcon } from './icons';
import { IconButton } from './StartScreen';

/** Native modal <dialog>: focus containment, Esc and focus return come from the platform. */
function useModal(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // React's autoFocus runs before the dialog opens (and so does nothing): focus the intended control now.
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

/** M2 (UI-SPEC §5): states the consequence; the destructive action is a Coral label, focus starts on the safe one. */
export function ConfirmDialog({ open, title, body, confirmLabel, onConfirm, onCancel }: {
  open: boolean; title: string; body: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
}) {
  const { t } = useI18n();
  const ref = useModal(open);
  return (
    <dialog ref={ref} onClose={onCancel} aria-labelledby="confirm-title" aria-describedby="confirm-body"
      className="m-auto w-[min(420px,calc(100vw-32px))] bg-graphite text-snow rounded-lg hairline shadow-panel p-6 open:motion-safe:animate-rise">
      <h2 id="confirm-title" className="text-subheading font-normal leading-[1.35]">{title}</h2>
      <p id="confirm-body" className="mt-2 text-chalk">{body}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" data-autofocus onClick={onCancel} className="min-h-11 px-5 rounded-pill bg-bone text-ink press">{t.classCard.cancel}</button>
        <button type="button" onClick={onConfirm} className="min-h-11 px-5 rounded-pill bg-white/5 hover:bg-white/10 text-coral press">{confirmLabel}</button>
      </div>
    </dialog>
  );
}

export type DrawerSample = { id: string; thumb: string };

/** FR-SMP-005: which files an import skipped, and why. */
export function ImportReportDialog({ open, title, rows, onClose }: { open: boolean; title: string; rows: { name: string; reason: string }[]; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useModal(open);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="report-title"
      className="m-auto w-[min(560px,calc(100vw-16px))] max-h-[calc(100dvh-32px)] bg-graphite text-snow rounded-lg hairline shadow-panel p-0 open:motion-safe:animate-rise">
      <div className="sticky top-0 flex items-center justify-between pl-6 pr-2 h-14 bg-graphite border-b-[length:var(--hairline)] border-[var(--line)]">
        <h2 id="report-title" className="text-base font-[450] truncate">{title}</h2>
        <IconButton label={t.importReport.close} onClick={onClose}><CloseIcon /></IconButton>
      </div>
      <ul className="p-2">
        {rows.map((r, i) => (
          <li key={i} className="grid gap-0.5 px-4 py-2.5 rounded-sm odd:bg-white/[0.02]">
            <span className="text-snow break-all">{r.name}</span>
            <span className="text-[13px] text-fog">{r.reason}</span>
          </li>
        ))}
      </ul>
    </dialog>
  );
}

/** D2 (UI-SPEC §5): every sample of one class; right drawer on desktop, bottom sheet on mobile. */
export function SamplesDrawer({ open, title, samples, onDelete, onClose, children }: {
  open: boolean; title: string; samples: DrawerSample[]; onDelete: (id: string) => void; onClose: () => void; children?: ReactNode;
}) {
  const { t } = useI18n();
  const ref = useModal(open);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="drawer-title"
      className="m-0 mt-auto sm:mt-0 sm:ml-auto w-full sm:w-[min(520px,100vw)] max-w-none h-[85dvh] sm:h-dvh max-h-none bg-graphite text-snow
        rounded-t-lg sm:rounded-none hairline shadow-panel p-0 open:motion-safe:animate-rise">
      <div className="sticky top-0 z-10 flex items-center justify-between pl-6 pr-2 h-14 bg-graphite border-b-[length:var(--hairline)] border-[var(--line)]">
        <h2 id="drawer-title" className="text-base font-[450] truncate">{title}</h2>
        <IconButton label={t.classCard.close} onClick={onClose}><CloseIcon /></IconButton>
      </div>
      <ul className="p-4 grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-2">
        {samples.map((s, i) => (
          <li key={s.id} className="relative group">
            <img src={s.thumb} alt="" className="w-full aspect-square rounded-xs object-cover bg-charcoal" />
            <button type="button" aria-label={fmt(t.classCard.deleteSample, { n: i + 1 })} onClick={() => onDelete(s.id)}
              className="absolute top-0 right-0 grid place-items-center size-11 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity duration-[var(--dur-fast)]">
              <span className="grid place-items-center size-6 rounded-full bg-void/80 text-snow"><CloseIcon className="size-3.5" /></span>
            </button>
          </li>
        ))}
      </ul>
      {children}
    </dialog>
  );
}

/** FR-PRJ-005: leaving a project with unsaved changes. Save is the default (focused) action. */
export function UnsavedDialog({ open, name, onSave, onDiscard, onCancel }: {
  open: boolean; name: string; onSave: () => void; onDiscard: () => void; onCancel: () => void;
}) {
  const { t } = useI18n();
  const ref = useModal(open);
  return (
    <dialog ref={ref} onClose={onCancel} aria-labelledby="unsaved-title" aria-describedby="unsaved-body"
      className="m-auto w-[min(440px,calc(100vw-32px))] bg-graphite text-snow rounded-lg hairline shadow-panel p-6 open:motion-safe:animate-rise">
      <h2 id="unsaved-title" className="text-subheading font-normal leading-[1.35]">{fmt(t.project.unsavedTitle, { name })}</h2>
      <p id="unsaved-body" className="mt-2 text-chalk">{t.project.unsavedBody}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onDiscard} className="min-h-11 px-5 rounded-pill bg-white/5 hover:bg-white/10 text-coral press">{t.project.discard}</button>
        <button type="button" onClick={onCancel} className="min-h-11 px-5 rounded-pill bg-white/5 hover:bg-white/10 text-snow press">{t.project.cancel}</button>
        <button type="button" data-autofocus onClick={onSave} className="min-h-11 px-5 rounded-pill bg-bone text-ink press">{t.project.saveAndContinue}</button>
      </div>
    </dialog>
  );
}

/**
 * M1 (UI-SPEC §5, FR-REC-002/003): offer the autosave found at launch. Skip asks once more; an autosave that can't
 * be read is offered as a raw file instead.
 */
export function RecoveryDialog({ open, name, savedAt, classes, samples, broken, onRecover, onDiscard, onExportRaw }: {
  open: boolean; name: string; savedAt: number; classes: number; samples: number; broken: boolean;
  onRecover: () => void; onDiscard: () => void; onExportRaw: () => void;
}) {
  const { t, lang } = useI18n();
  const ref = useModal(open);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const confirmSkipWasShown = useRef(false); // after Back, focus returns to Recover (the dialog is already open)
  if (confirmSkip) confirmSkipWasShown.current = true;
  const time = new Date(savedAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const primary = 'min-h-11 px-5 rounded-pill bg-bone text-ink press';
  const ghost = 'min-h-11 px-5 rounded-pill bg-white/5 hover:bg-white/10 text-snow press';
  return (
    // No dismissal without a decision: Esc is refused, and if the browser closes it anyway (a repeated Esc), it reopens.
    <dialog ref={ref} onCancel={(e) => e.preventDefault()} onClose={() => open && ref.current?.showModal()} aria-labelledby="recover-title" aria-describedby="recover-body"
      className="m-auto w-[min(460px,calc(100vw-32px))] bg-graphite text-snow rounded-lg hairline shadow-panel p-6 open:motion-safe:animate-rise">
      <h2 id="recover-title" className="text-subheading font-normal leading-[1.35]">{t.project.recoverTitle}</h2>
      <p id="recover-body" className="mt-2 text-chalk leading-[1.5]">
        {broken ? t.project.recoverBroken
          : confirmSkip ? t.project.skipConfirm
          : fmt(t.project.recoverBody, { name, time, classes, samples })}
      </p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        {broken ? (
          <>
            <button type="button" onClick={onDiscard} className={`${ghost} text-coral`}>{t.project.skipYes}</button>
            <button type="button" data-autofocus onClick={onExportRaw} className={primary}>{t.project.exportRaw}</button>
          </>
        ) : confirmSkip ? (
          <>
            <button type="button" onClick={onDiscard} className={`${ghost} text-coral`}>{t.project.skipYes}</button>
            <button type="button" autoFocus onClick={() => setConfirmSkip(false)} className={primary}>{t.project.back}</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setConfirmSkip(true)} className={ghost}>{t.project.skip}</button>
            <button type="button" data-autofocus autoFocus={confirmSkipWasShown.current} onClick={onRecover} className={primary}>{t.project.recover}</button>
          </>
        )}
      </div>
    </dialog>
  );
}

/** Phone capture frame (UI-SPEC §4.7): a modal bottom sheet, 90% of the screen, clear of the gesture bar. */
export function CaptureSheet({ title, count, closeLabel, onClose, children }: { title: string; count: string; closeLabel: string; onClose: () => void; children: ReactNode }) {
  const ref = useModal(true);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="fixed inset-x-0 top-auto bottom-0 m-0 w-full max-w-none h-[90dvh] max-h-none overflow-y-auto overscroll-contain bg-graphite text-snow rounded-t-lg hairline shadow-panel
        px-4 pt-2 pb-[calc(16px+env(safe-area-inset-bottom))] open:motion-safe:animate-[sheet-in_var(--dur-slow)_var(--ease-out)_both] open:motion-reduce:animate-[fade-in_var(--dur-base)_both]">
      <div aria-hidden="true" className="mx-auto mb-2 h-1 w-10 rounded-full bg-white/15" />
      <header className="flex items-center gap-3 min-h-11">
        <h2 className="text-base font-[450] truncate">{title}</h2>
        <span className="shrink-0 text-fog tabular-nums">{count}</span>
        <button type="button" onClick={onClose} className="ml-auto shrink-0 min-h-11 px-4 rounded-pill bg-white/5 hover:bg-white/10 text-snow press">{closeLabel}</button>
      </header>
      {children}
    </dialog>
  );
}
