import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { dictionaries, type Dictionary, type Lang } from './dictionaries';
import { initialLang, LANG_STORAGE_KEY } from './language';

const readStored = () => {
  try { return localStorage.getItem(LANG_STORAGE_KEY); } catch { return null; }
};

type I18n = { lang: Lang; t: Dictionary; setLang: (l: Lang) => void };
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => initialLang(readStored()));
  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem(LANG_STORAGE_KEY, lang); } catch { /* private mode: keep in memory */ }
  }, [lang]);
  return <Ctx.Provider value={{ lang, t: dictionaries[lang], setLang }}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
