import { strToU8, zipSync } from 'fflate';
import { useEffect, useRef, useState } from 'react';
import type { ModelPackage } from '../core/export';
import { SNIPPET_SOURCE, SNIPPET_TABS, SNIPPETS, type SnippetKind } from './exportSnippets';
import { fmt } from './i18n/fmt';
import { useI18n } from './i18n/I18nProvider';
import { CloseIcon } from './icons';
import { IconButton } from './StartScreen';
import { isNativeAndroid, shareFile } from '../platform/device';

const PACKAGE = {
  image: { zip: 'tm-my-image-model.zip', lib: '@teachablemachine/image' },
  pose: { zip: 'tm-my-pose-model.zip', lib: '@teachablemachine/pose' },
  audio: { zip: 'tm-my-audio-model.zip', lib: '@tensorflow-models/speech-commands' },
};
const CONVERT = `python -m pip install tensorflowjs
tensorflowjs_converter --input_format=tfjs_layers_model \\
  --output_format=keras my_model/model.json keras_model.h5`;

type Status = { kind: 'idle' } | { kind: 'packing' } | { kind: 'done' } | { kind: 'error'; message: string };

/** M3 (UI-SPEC §5). `build` serialises the current model; called on demand so an open dialog costs nothing. */
export function ExportDialog({ open, type, stale, build, onClose }: {
  open: boolean;
  /** Which Teachable Machine library the package is for. */
  type: 'image' | 'pose' | 'audio';
  stale: boolean;
  build: () => Promise<ModelPackage>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<'tfjs' | 'other'>('tfjs');
  const tabs = SNIPPET_TABS[type];
  const ZIP_NAME = PACKAGE[type].zip;
  const [picked, setSnippet] = useState<SnippetKind>(tabs[0].kind);
  const snippet = tabs.some((x) => x.kind === picked) ? picked : tabs[0].kind;
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [copied, setCopied] = useState<'no' | 'yes' | 'blocked'>('no');

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setStatus({ kind: 'idle' }); d.showModal(); }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    if (copied === 'no') return;
    const id = setTimeout(() => setCopied('no'), copied === 'yes' ? 1500 : 5000);
    return () => clearTimeout(id);
  }, [copied]);

  async function download() {
    setStatus({ kind: 'packing' });
    try {
      const pkg = await build();
      const zip = zipSync({
        'model.json': strToU8(pkg['model.json']),
        'weights.bin': new Uint8Array(pkg['weights.bin']),
        'metadata.json': strToU8(pkg['metadata.json']),
      });
      if (isNativeAndroid()) { // FR-EXP-005
        setStatus((await shareFile(zip, ZIP_NAME)) ? { kind: 'done' } : { kind: 'idle' });
        return;
      }
      const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: ZIP_NAME });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setStatus({ kind: 'done' });
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(SNIPPETS[snippet]); setCopied('yes'); } catch { setCopied('blocked'); }
  }

  const tab = (active: boolean) => `min-h-11 px-4 rounded-[7px] transition-colors duration-[var(--dur-fast)] ${active ? 'bg-cta text-on-cta' : 'text-muted hover:text-fg'}`;

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="export-title"
      className="m-auto w-[min(720px,calc(100vw-16px))] max-h-[calc(100dvh-16px)] max-md:w-full max-md:max-w-none max-md:h-dvh max-md:max-h-none max-md:rounded-none max-md:pb-[env(safe-area-inset-bottom)] bg-surface text-fg rounded-lg hairline shadow-panel p-0 open:motion-safe:animate-rise">
      <div className="sticky top-0 z-10 flex items-center justify-between pl-6 pr-2 h-14 bg-surface border-b-[length:var(--hairline)] border-[var(--line)]">
        <h2 id="export-title" className="text-subheading font-normal">{t.export.title}</h2>
        <IconButton label={t.export.close} onClick={onClose}><CloseIcon /></IconButton>
      </div>

      <div className="p-4 sm:p-6 space-y-6">
        <div role="radiogroup" aria-label={t.export.formats} className="inline-grid grid-cols-2 gap-1 p-1 rounded-pill bg-raised">
          <button type="button" role="radio" aria-checked={format === 'tfjs'} onClick={() => setFormat('tfjs')} className={tab(format === 'tfjs')}>{t.export.tfjs}</button>
          <button type="button" role="radio" aria-checked={format === 'other'} onClick={() => setFormat('other')} className={tab(format === 'other')}>{t.export.other}</button>
        </div>

        {format === 'tfjs' ? (
          <section className="space-y-4">
            <p className="text-soft leading-[1.5] max-w-[65ch]">{fmt(t.export.tfjsBody, { lib: PACKAGE[type].lib })}</p>
            {stale && <p role="alert" className="pl-3 border-l-2 border-accent text-[13px] text-soft leading-[1.45] max-w-[65ch]">{t.export.stale}</p>}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={download} disabled={status.kind === 'packing'}
                className="min-h-11 px-5 rounded-pill bg-cta text-on-cta press disabled:opacity-60">
                {status.kind === 'packing' ? t.export.packing : isNativeAndroid() ? (stale ? t.export.shareStale : t.export.share) : stale ? t.export.downloadStale : t.export.download}
              </button>
              <span role="status" aria-live="polite" className="text-[13px]">
                {status.kind === 'done' && <span className="text-success">✓ {fmt(t.export.done, { file: ZIP_NAME })}</span>}
                {status.kind === 'error' && <span className="text-danger">{fmt(t.export.failed, { message: status.message })}</span>}
              </span>
            </div>
          </section>
        ) : (
          <section className="space-y-3">
            <p className="text-soft leading-[1.5] max-w-[65ch]">{t.export.otherBody}</p>
            <pre className="p-3 rounded-sm bg-canvas hairline text-[13px] text-soft overflow-x-auto"><code>{CONVERT}</code></pre>
            <p className="text-muted text-[13px]">{t.export.otherGuide}</p>
          </section>
        )}

        {format === 'tfjs' && (
          <section aria-labelledby="snippets-title" className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 id="snippets-title" className="text-base font-[450]">{t.export.snippets}</h3>
              <div role="tablist" className="inline-flex gap-1 p-1 rounded-pill bg-raised">
                {tabs.map(({ kind, label }) => (
                  <button key={kind} type="button" role="tab" aria-selected={snippet === kind} onClick={() => setSnippet(kind)} className={tab(snippet === kind)}>
                    {label}
                  </button>
                ))}
              </div>
              <button type="button" onClick={copy} className="ml-auto min-h-11 px-4 rounded-pill bg-tint/5 hover:bg-tint/10 press">
                {copied === 'yes' ? `✓ ${t.export.copied}` : t.export.copy}
              </button>
            </div>
            {copied === 'blocked' && <p role="alert" className="text-danger text-[13px]">{t.export.copyBlocked}</p>}
            <pre role="tabpanel" aria-label={snippet} className="max-h-[40dvh] overflow-auto p-3 rounded-sm bg-canvas hairline text-[12px] leading-[1.5] text-soft"><code>{SNIPPETS[snippet]}</code></pre>
            <p className="text-muted text-[13px]">{fmt(t.export.attribution, { source: SNIPPET_SOURCE })}</p>
          </section>
        )}
      </div>
    </dialog>
  );
}
