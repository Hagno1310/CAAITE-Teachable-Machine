import { useEffect, useRef } from 'react';
import { dictionaries, type Lang } from './i18n/dictionaries';
import { useI18n } from './i18n/I18nProvider';
import { CloseIcon } from './icons';
import { IconButton } from './StartScreen';

const LANG_LABEL: Record<Lang, string> = { vi: 'Tiếng Việt', en: 'English' };

// M4. Native <dialog>: modal focus containment, Esc to close and focus return come from the platform.
export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang, setLang } = useI18n();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="settings-title"
      className="m-auto w-[min(440px,calc(100vw-32px))] max-h-[calc(100dvh-32px)] bg-graphite text-snow rounded-lg hairline shadow-panel p-0 open:motion-safe:animate-rise"
    >
      <div className="flex items-center justify-between pl-6 pr-2 h-14 border-b border-[length:var(--hairline)] border-[var(--line)]">
        <h2 id="settings-title" className="text-subheading font-normal">{t.settings.title}</h2>
        <IconButton label={t.settings.close} onClick={onClose}><CloseIcon /></IconButton>
      </div>

      <div className="p-6 space-y-8">
        <fieldset>
          <legend className="text-fog mb-3">{t.settings.language}</legend>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-pill bg-charcoal">
            {(Object.keys(dictionaries) as Lang[]).map((l) => (
              <label key={l} className="relative">
                <input type="radio" name="lang" value={l} checked={lang === l} onChange={() => setLang(l)} className="peer sr-only" />
                <span className="flex items-center justify-center min-h-11 rounded-[7px] cursor-pointer text-fog transition-colors duration-[var(--dur-fast)]
                  peer-checked:bg-bone peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-ring-blue">
                  {LANG_LABEL[l]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section aria-labelledby="about-title">
          <h3 id="about-title" className="text-fog font-normal mb-3">{t.settings.about}</h3>
          <p className="text-snow">{t.app.name}</p>
          <p className="mt-1 text-fog">{t.settings.version} <span className="text-chalk tabular-nums">{__APP_VERSION__}</span></p>
          <p className="mt-4 text-chalk leading-[1.5]">{t.settings.credits}</p>
          <p className="mt-2 text-fog">{t.settings.license}</p>
        </section>
      </div>
    </dialog>
  );
}
