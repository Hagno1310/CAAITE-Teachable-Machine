import { dictionaries, type Lang } from './dictionaries';

export const LANG_STORAGE_KEY = 'ctm.lang';

export function initialLang(stored: string | null): Lang {
  return stored !== null && Object.hasOwn(dictionaries, stored) ? (stored as Lang) : 'vi';
}
