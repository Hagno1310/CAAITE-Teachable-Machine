import { cloneElement, useState, type ReactElement } from 'react';
import type { TrainingSettings } from '../core/classifier';
import { BATCH_SIZES, MAX_EPOCHS, validateSettings } from '../core/settings';
import type { ModelStatus, Readiness, TrainingErrorKind } from '../core/training';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { InfoIcon } from './icons';

export type TrainState =
  | { status: 'idle' }
  | { status: 'training'; epoch: number; total: number }
  | { status: 'done' }
  | { status: 'stopped' }
  | { status: 'error'; kind: TrainingErrorKind; message: string };

/** Training panel (UI-SPEC §4.5): start/stop, settings, progress, stale banner, recoverable errors. */
export function TrainPanel({ readiness, state, canStart, onTrain, onStop, settings, defaults, onSettings, reducedBatch, modelStatus, canTryWasm, onTryWasm, onInsights, hasModel, slow }: {
  readiness: Readiness;
  state: TrainState;
  /** Base model loaded and no import/recording in flight. */
  canStart: boolean;
  onTrain: () => void;
  onStop: () => void;
  settings: TrainingSettings;
  defaults: TrainingSettings;
  onSettings: (s: TrainingSettings) => void;
  /** Batch size actually used when smaller than the chosen one (FR-TRN-004). */
  reducedBatch: number | null;
  modelStatus: ModelStatus;
  canTryWasm: boolean;
  onTryWasm: () => void;
  /** Opens D1; null when there is no report to show (no model yet, or one loaded from a file). */
  onInsights: (() => void) | null;
  hasModel: boolean;
  /** FR-SMP-015: many samples on Android; a warning, never a block. */
  slow: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const training = state.status === 'training';
  const check = validateSettings(settings);
  const reason = !readiness.ok ? notReady(readiness, t.train) : !check.ok ? t.train.invalid : null;

  return (
    <section aria-labelledby="train-title" data-flow="train" className="bg-surface rounded-md hairline shadow-panel p-4 sm:p-5">
      <h2 id="train-title" className="text-base font-[450]">{t.train.title}</h2>

      {modelStatus === 'stale' && !training && (
        <p className="mt-3 pl-3 border-l-2 border-accent text-[13px] text-soft leading-[1.45]">
          {t.train.stale}
        </p>
      )}

      {training ? (
        <button type="button" onClick={onStop} aria-describedby="train-status"
          className="mt-4 w-full min-h-11 px-5 rounded-pill bg-tint/5 hover:bg-tint/10 text-fg press">
          {t.train.stop}
        </button>
      ) : (
        <button type="button" onClick={onTrain} disabled={!readiness.ok || !check.ok || !canStart} aria-describedby="train-status"
          // Phones: once the model is current, "Tiếp: Chạy thử" below is the main action, so Train steps back.
          className={`mt-4 w-full min-h-11 px-5 rounded-pill bg-cta text-on-cta press disabled:bg-raised disabled:text-subtle disabled:pointer-events-none
            ${modelStatus === 'current' ? 'max-md:bg-tint/5 max-md:text-fg' : ''}`}>
          {modelStatus === 'stale' ? t.train.retrain : t.train.button}
        </button>
      )}

      <div id="train-status" role="status" aria-live="polite" className="mt-3 min-h-5 text-[13px] leading-[1.45]">
        {reason && !training && <p className="text-muted">{reason}</p>}
        {slow && !reason && !training && <p className="pl-3 border-l-2 border-accent text-soft">{t.train.slow}</p>}
        {training && (
          <>
            <div className="h-1 rounded-full bg-raised overflow-hidden" aria-hidden="true">
              <div className="h-full bg-accent origin-left transition-transform duration-[var(--dur-base)] ease-[var(--ease-out)]"
                style={{ transform: `scaleX(${state.epoch / state.total})` }} />
            </div>
            <p className="mt-2 text-soft tabular-nums">{fmt(t.train.epoch, { n: state.epoch, total: state.total })}</p>
          </>
        )}
        {state.status === 'done' && !reason && modelStatus === 'current' && <p className="text-success">✓ {t.train.done}</p>}
        {state.status === 'stopped' && <p className="text-soft">{t.train.stopped}</p>}
      </div>

      {state.status === 'error' && (
        <div role="alert" className="mt-3 p-3 rounded-sm bg-danger/10 text-[13px] leading-[1.45]">
          <p className="text-danger">
            {state.kind === 'memory' ? t.train.memory : state.kind === 'webgl' ? t.train.webgl : fmt(t.train.failed, { message: state.message })}
          </p>
          {canTryWasm && state.kind !== 'unknown' && (
            <button type="button" onClick={onTryWasm} className="mt-2 min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 text-fg press">{t.train.tryWasm}</button>
          )}
        </div>
      )}

      <div className="mt-4 border-t-[length:var(--hairline)] border-[var(--line)] pt-2">
        <button type="button" onClick={onInsights ?? undefined} disabled={!onInsights || training}
          className="w-full min-h-11 flex items-center justify-between text-muted hover:text-fg disabled:opacity-40 disabled:hover:text-muted">
          {t.insights.open}
          <span aria-hidden="true">›</span>
        </button>
        {hasModel && !onInsights && <p className="-mt-1 mb-1 text-[12px] text-muted">{t.insights.unavailable}</p>}
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="train-settings"
          className="w-full min-h-11 flex items-center justify-between text-muted hover:text-fg">
          {t.train.settings}
          <span aria-hidden="true" className={`transition-transform duration-[var(--dur-fast)] ${open ? 'rotate-90' : ''}`}>›</span>
        </button>
        {open && (
          <fieldset id="train-settings" disabled={training} className="mt-2 grid gap-4 m-0 p-0 border-0 min-w-0 motion-safe:animate-rise">
            <Field label={t.train.epochs} hint={t.train.epochsHint} invalid={!check.ok && check.field === 'epochs'} invalidText={t.train.invalid}>
              <input type="number" inputMode="numeric" min={1} max={MAX_EPOCHS} step={1} value={Number.isNaN(settings.epochs) ? '' : settings.epochs}
                onChange={(e) => onSettings({ ...settings, epochs: e.target.value === '' ? NaN : Number(e.target.value) })} className={input} />
            </Field>
            <Field label={t.train.batchSize} hint={t.train.batchHint}>
              <select value={settings.batchSize} onChange={(e) => onSettings({ ...settings, batchSize: Number(e.target.value) })} className={input}>
                {BATCH_SIZES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </Field>
            {reducedBatch !== null && <p className="-mt-2 text-[13px] text-soft">{fmt(t.train.batchReduced, { n: reducedBatch })}</p>}
            <Field label={t.train.learningRate} hint={t.train.lrHint} invalid={!check.ok && check.field === 'learningRate'} invalidText={t.train.invalid}>
              <input type="number" inputMode="decimal" min={0} max={1} step="any" value={Number.isNaN(settings.learningRate) ? '' : settings.learningRate}
                onChange={(e) => onSettings({ ...settings, learningRate: e.target.value === '' ? NaN : Number(e.target.value) })} className={input} />
            </Field>
            <button type="button" onClick={() => onSettings(defaults)} className="justify-self-start min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 text-fg press disabled:opacity-40">
              {t.train.reset}
            </button>
          </fieldset>
        )}
      </div>
    </section>
  );
}

const input = 'w-full min-h-11 px-3 rounded-xs bg-raised hairline text-fg tabular-nums aria-invalid:ring-[1.5px] aria-invalid:ring-danger';

function Field({ label, hint, invalid = false, invalidText, children }: { label: string; hint: string; invalid?: boolean; invalidText?: string; children: ReactElement }) {
  const { t } = useI18n();
  const [showHint, setShowHint] = useState(false); // user-opened only: a hint appearing on its own would shift the panel
  const id = label.replace(/\W+/g, '-').toLowerCase();
  return (
    <div className="grid gap-1 text-[13px] text-muted">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-soft">{label}</label>
        <button type="button" onClick={() => setShowHint((v) => !v)} aria-expanded={showHint} aria-label={`${t.train.about} ${label}`}
          className="grid place-items-center size-11 -my-3 -mr-3 rounded-pill text-muted hover:text-fg"><InfoIcon className="size-4" /></button>
      </div>
      <span id={`${id}-hint`} className={showHint ? 'leading-[1.4]' : 'sr-only'}>{hint}</span>
      {cloneElement(children, { id, 'aria-invalid': invalid, 'aria-describedby': `${id}-hint` } as Record<string, unknown>)}
      {invalid && <span className="text-danger">{invalidText}</span>}
    </div>
  );
}

/** FR-TRN-001/011: why Train is disabled, in words (Audio shows its progress, e.g. "12/20 giây"). */
function notReady(r: Exclude<Readiness, { ok: true }>, tt: { needTwoClasses: string; emptyClass: string; needBackground: string; tooFewSamples: string }): string {
  switch (r.reason) {
    case 'needTwoClasses': return tt.needTwoClasses;
    case 'emptyClass': return fmt(tt.emptyClass, { name: r.className });
    case 'needBackground': return fmt(tt.needBackground, { have: r.have, need: r.need });
    case 'tooFewSamples': return fmt(tt.tooFewSamples, { name: r.className, have: r.have, need: r.need });
  }
}
