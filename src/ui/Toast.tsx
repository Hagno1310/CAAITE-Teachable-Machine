import { useEffect } from 'react';
import { useI18n } from './i18n/I18nProvider';
import { CloseIcon } from './icons';
import { IconButton } from './StartScreen';

export const TOAST_MS = 5000;
export const MAX_TOASTS = 3;

/** `at` identifies a toast (and restarts its timer when a message repeats). */
export type ToastState = { message: string; at: number; action?: { label: string; run: () => void } };

/** Toast stack (UI-SPEC §5, up to 3): each one has its own 5 s window, so an earlier Undo stays usable. */
export function Toasts({ toasts, onDismiss }: { toasts: ToastState[]; onDismiss: (at: number) => void }) {
  return (
    <div role="status" aria-live="polite" className="fixed z-20 bottom-4 inset-x-4 sm:inset-x-auto sm:right-6 sm:bottom-6 flex flex-col items-center sm:items-end gap-2 pointer-events-none">
      {toasts.map((toast) => <ToastItem key={toast.at} toast={toast} onDone={() => onDismiss(toast.at)} />)}
    </div>
  );
}

function ToastItem({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    const id = setTimeout(onDone, TOAST_MS);
    return () => clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- one window per toast

  return (
    <div className="pointer-events-auto relative overflow-hidden flex items-center gap-1 max-w-[380px] bg-graphite rounded-md hairline shadow-panel py-1.5 pl-4 pr-1 motion-safe:animate-rise">
      <span className="py-2 leading-[1.45] mr-2">{toast.message}</span>
      {toast.action && (
        <button type="button" onClick={() => { toast.action!.run(); onDone(); }}
          className="shrink-0 min-h-11 px-3 rounded-pill text-arc-blue hover:bg-white/5 press">
          {toast.action.label}
        </button>
      )}
      <IconButton label={t.classCard.dismiss} onClick={onDone}><CloseIcon className="size-4" /></IconButton>
      {toast.action && (
        <span aria-hidden="true" className="absolute left-0 bottom-0 h-0.5 w-full bg-signal-blue origin-left"
          style={{ animation: `toast-countdown ${TOAST_MS}ms linear both` }} />
      )}
    </div>
  );
}
