import { ArrowIcon } from './icons';
import { useI18n } from './i18n/I18nProvider';

export type Step = 1 | 2 | 3;

/** Phone layout (UI-SPEC §2, §4.7): ① Samples → ② Training → ③ Preview. Steps change only by tap, never by swipe. */
export function Stepper({ step, done, previewLocked, onStep }: {
  step: Step;
  /** ✓ on ① (ready to train) and ② (a current model). */
  done: [boolean, boolean];
  previewLocked: boolean;
  onStep: (s: Step) => void;
}) {
  const { t } = useI18n();
  const labels = [t.stepper.samples, t.stepper.train, t.stepper.preview];
  return (
    <nav aria-label={t.stepper.label}
      className="md:hidden sticky top-[calc(48px+env(safe-area-inset-top))] z-10 grid grid-cols-3 bg-canvas border-b-[length:var(--hairline)] border-[var(--line)]">
      {labels.map((label, i) => {
        const n = (i + 1) as Step;
        const current = step === n;
        const locked = n === 3 && previewLocked;
        return (
          <button key={n} type="button" disabled={locked} aria-current={current ? 'step' : undefined}
            title={locked ? t.stepper.locked : undefined} onClick={() => onStep(n)}
            className={`relative min-h-12 px-1 flex items-center justify-center gap-1.5 text-[13px] transition-colors duration-[var(--dur-fast)] disabled:text-subtle
              ${current ? 'text-fg' : 'text-muted hover:text-fg'}`}>
            <span aria-hidden="true" className={`grid place-items-center size-5 rounded-full text-[11px] tabular-nums ${n < 3 && done[i] ? 'bg-success/15 text-success' : current ? 'bg-cta text-on-cta' : 'hairline'}`}>
              {n < 3 && done[i] ? '✓' : n}
            </span>
            {label}
            {n < 3 && done[i] && <span className="sr-only">({t.stepper.done})</span>}
            <span aria-hidden="true" className={`absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-accent transition-opacity duration-[var(--dur-fast)] ${current ? '' : 'opacity-0'}`} />
          </button>
        );
      })}
    </nav>
  );
}

/** The "Next" action at the end of a step (phone only). */
export function NextStep({ label, onClick, primary = false }: { label: string; onClick: () => void; primary?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={`md:hidden w-full min-h-12 px-5 inline-flex items-center justify-center gap-2 rounded-pill press
        ${primary ? 'bg-cta text-on-cta shadow-panel' : 'bg-tint/5 hover:bg-tint/10 text-fg'}`}>
      {label} <ArrowIcon className="size-4" aria-hidden="true" />
    </button>
  );
}
