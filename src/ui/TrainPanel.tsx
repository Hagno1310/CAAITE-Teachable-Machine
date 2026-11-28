import type { Readiness } from '../core/training';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';

export type TrainState =
  | { status: 'idle' }
  | { status: 'training'; epoch: number; total: number }
  | { status: 'done' }
  | { status: 'error'; message: string };

export function TrainPanel({ readiness, state, canStart, onTrain }: {
  readiness: Readiness;
  state: TrainState;
  /** Base model loaded and no import/preview in flight. */
  canStart: boolean;
  onTrain: () => void;
}) {
  const { t } = useI18n();
  const training = state.status === 'training';
  const reason = !readiness.ok
    ? readiness.reason === 'needTwoClasses' ? t.train.needTwoClasses : fmt(t.train.emptyClass, { name: readiness.className })
    : null;

  return (
    <section aria-labelledby="train-title" data-flow="train" className="bg-graphite rounded-md hairline shadow-panel p-4 sm:p-5">
      <h2 id="train-title" className="text-base font-[450]">{t.train.title}</h2>
      <button type="button" onClick={onTrain} disabled={!readiness.ok || training || !canStart}
        aria-describedby="train-status"
        className="mt-4 w-full min-h-11 px-5 rounded-pill bg-bone text-ink press disabled:bg-charcoal disabled:text-ash disabled:pointer-events-none">
        {training ? t.train.training : t.train.button}
      </button>

      <div id="train-status" role="status" aria-live="polite" className="mt-3 min-h-5 text-[13px] leading-[1.45]">
        {reason && <p className="text-fog">{reason}</p>}
        {training && (
          <>
            <div className="h-1 rounded-full bg-charcoal overflow-hidden" aria-hidden="true">
              <div className="h-full bg-signal-blue origin-left transition-transform duration-[var(--dur-base)] ease-[var(--ease-out)]"
                style={{ transform: `scaleX(${state.epoch / state.total})` }} />
            </div>
            <p className="mt-2 text-chalk tabular-nums">{fmt(t.train.epoch, { n: state.epoch, total: state.total })}</p>
          </>
        )}
        {state.status === 'done' && !reason && <p className="text-mint">✓ {t.train.done}</p>}
        {state.status === 'error' && <p className="text-coral">{fmt(t.train.failed, { message: state.message })}</p>}
      </div>
    </section>
  );
}
