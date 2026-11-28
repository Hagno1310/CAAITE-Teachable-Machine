import { useRef } from 'react';
import { useI18n } from './i18n/I18nProvider';
import { classColor, IMAGE_ACCEPT } from './imageInput';

export type PreviewResult = { image: string; rows: { id: string; name: string; color: number; confidence: number }[] };

export function PreviewPanel({ hasModel, busy, error, result, onFile }: {
  hasModel: boolean;
  busy: boolean;
  error: boolean;
  result: PreviewResult | null;
  onFile: (file: File) => void;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);

  return (
    <section aria-labelledby="preview-title" className="bg-graphite rounded-md hairline shadow-panel p-4 sm:p-5">
      <h2 id="preview-title" className="text-base font-[450]">{t.preview.title}</h2>
      {!hasModel ? (
        <p className="mt-3 text-fog leading-[1.45]">{t.preview.noModel}</p>
      ) : (
        <>
          <button type="button" disabled={busy} onClick={() => input.current?.click()}
            className="mt-4 min-h-11 px-4 rounded-pill bg-white/5 hover:bg-white/10 press disabled:opacity-40">
            {t.preview.chooseFile}
          </button>
          <input ref={input} type="file" accept={IMAGE_ACCEPT} hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }} />
          {error && <p role="alert" className="mt-3 text-coral">{t.preview.badFile}</p>}
          {result && (
            <div className="mt-4 flex flex-wrap gap-4 items-start">
              <img src={result.image} alt={t.preview.inputAlt} width={112} height={112} className="size-28 rounded-sm object-cover bg-charcoal" />
              <div className="flex-1 min-w-[220px]">
                <h3 className="text-fog text-[13px] mb-2">{t.preview.output}</h3>
                <ul className="space-y-2" aria-live="polite">
                  {result.rows.map((r) => <ConfidenceBar key={r.id} {...r} />)}
                </ul>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ConfidenceBar({ name, color, confidence }: { name: string; color: number; confidence: number }) {
  const pct = Math.round(confidence * 100);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_minmax(64px,2fr)_3rem] items-center gap-3 min-h-8" data-testid="confidence">
      <span className="flex items-center gap-2 truncate">
        <span className="size-2 rounded-full shrink-0" style={{ background: classColor(color) }} aria-hidden="true" />
        <span className="truncate">{name}</span>
      </span>
      <span className="h-2 rounded-pill bg-charcoal overflow-hidden" aria-hidden="true">
        <span className="block h-full origin-left transition-transform duration-[var(--dur-base)] ease-[var(--ease-out)]"
          style={{ background: classColor(color), transform: `scaleX(${confidence})` }} />
      </span>
      <span className="text-right tabular-nums text-chalk">{pct}%</span>
    </li>
  );
}
