import { useEffect, useRef, type ReactNode } from 'react';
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
    if (open && !d.open) d.showModal();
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
        {open && <button type="button" autoFocus onClick={onCancel} className="min-h-11 px-5 rounded-pill bg-bone text-ink press">{t.classCard.cancel}</button>}
        <button type="button" onClick={onConfirm} className="min-h-11 px-5 rounded-pill bg-white/5 hover:bg-white/10 text-coral press">{confirmLabel}</button>
      </div>
    </dialog>
  );
}

export type DrawerSample = { id: string; thumb: string };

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
      <div className="sticky top-0 z-10 flex items-center justify-between pl-6 pr-2 h-14 bg-graphite border-b border-[length:var(--hairline)] border-[var(--line)]">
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
