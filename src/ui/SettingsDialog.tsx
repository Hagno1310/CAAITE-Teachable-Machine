import { useEffect, useRef } from 'react';
import { dictionaries, type Lang } from './i18n/dictionaries';
import { useI18n } from './i18n/I18nProvider';
import { CloseIcon } from './icons';
import { IconButton } from './StartScreen';
import type { ThemePreference } from './theme';

const LANG_LABEL: Record<Lang, string> = { vi: 'Tiếng Việt', en: 'English' };

// M4. Native <dialog>: modal focus containment, Esc to close and focus return come from the platform.
export function SettingsDialog({ open, onClose, theme, setTheme }: { open: boolean; onClose: () => void; theme: ThemePreference; setTheme: (t: ThemePreference) => void }) {
  const { t, lang, setLang } = useI18n();
  const themes: [ThemePreference, string][] = [['system', t.settings.themeSystem], ['light', t.settings.themeLight], ['dark', t.settings.themeDark]];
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
      className="m-auto w-[min(440px,calc(100vw-32px))] max-h-[calc(100dvh-32px)] bg-surface text-fg rounded-lg hairline shadow-panel p-0 open:motion-safe:animate-rise"
    >
      <div className="flex items-center justify-between pl-6 pr-2 h-14 border-b-[length:var(--hairline)] border-[var(--line)]">
        <h2 id="settings-title" className="text-subheading font-normal">{t.settings.title}</h2>
        <IconButton label={t.settings.close} onClick={onClose}><CloseIcon /></IconButton>
      </div>

      <div className="p-6 space-y-8">
        <fieldset>
          <legend className="text-muted mb-3">{t.settings.language}</legend>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-pill bg-raised">
            {(Object.keys(dictionaries) as Lang[]).map((l) => (
              <label key={l} className="relative">
                <input type="radio" name="lang" value={l} checked={lang === l} onChange={() => setLang(l)} className="peer sr-only" />
                <span className="flex items-center justify-center min-h-11 rounded-[7px] cursor-pointer text-muted transition-colors duration-[var(--dur-fast)]
                  peer-checked:bg-cta peer-checked:text-on-cta peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                  {LANG_LABEL[l]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-muted mb-3">{t.settings.theme}</legend>
          <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-1 p-1 rounded-pill bg-raised">
            {themes.map(([value, label]) => (
              <label key={value} className="relative">
                <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setTheme(value)} className="peer sr-only" />
                <span className="flex items-center justify-center min-h-11 px-1 whitespace-nowrap rounded-[7px] cursor-pointer text-muted transition-colors duration-[var(--dur-fast)]
                  peer-checked:bg-cta peer-checked:text-on-cta peer-focus-visible:outline-2 peer-focus-visible:outline-ring">
                  {label}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section aria-labelledby="about-title">
          <h3 id="about-title" className="text-muted font-normal mb-3">{t.settings.about}</h3>
          <p className="text-fg">{t.app.name}</p>
          <p className="mt-1 text-muted">{t.settings.version} <span className="text-soft tabular-nums">{__APP_VERSION__}</span></p>
          <p className="mt-4 text-soft leading-[1.5]">{t.settings.credits}</p>
          <p className="mt-2 text-muted">{t.settings.license}</p>
        </section>
      </div>
    </dialog>
  );
}
