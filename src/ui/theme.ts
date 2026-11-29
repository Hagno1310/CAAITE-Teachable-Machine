// Light / Dark theme (#19). public/theme-boot.js applies the stored choice before first paint (no dark flash);
// this module keeps it in sync afterwards (Settings changes, OS changes while on "system") and tells the native shell,
// which saves the choice and applies it to its own chrome on the next launch too.
import { registerPlugin } from '@capacitor/core';
import { useEffect, useState } from 'react';
import { isNativeAndroid } from '../platform/device';

export type ThemePreference = 'system' | 'light' | 'dark';
export type Theme = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'ctm.theme'; // same key as public/theme-boot.js

export const storedPreference = (raw: string | null): ThemePreference => (raw === 'light' || raw === 'dark' ? raw : 'system');
export const resolveTheme = (pref: ThemePreference, systemLight: boolean): Theme =>
  pref === 'system' ? (systemLight ? 'light' : 'dark') : pref;

const systemQuery = () => window.matchMedia('(prefers-color-scheme: light)');

// Native shells: Electron preload (electron/preload.cjs) and the Android plugin written by scripts/patch-android.mjs.
type CtmNative = { setTheme(pref: ThemePreference): void };
const AndroidTheme = registerPlugin<{ set(o: { pref: ThemePreference }): Promise<void> }>('Theme');

function applyTheme(pref: ThemePreference, theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  // Browser/OS chrome around the page (Android task switcher) matches the canvas.
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--color-canvas').trim());
  (window as Window & { ctmNative?: CtmNative }).ctmNative?.setTheme(pref); // Electron: title bar, window background
  if (isNativeAndroid()) AndroidTheme.set({ pref }).catch(() => {}); // best effort: bars keep the OS look
}

export function useThemePreference() {
  const [pref, setPref] = useState<ThemePreference>(() => {
    try { return storedPreference(localStorage.getItem(THEME_STORAGE_KEY)); } catch { return 'system'; }
  });
  useEffect(() => {
    try { localStorage.setItem(THEME_STORAGE_KEY, pref); } catch { /* private mode: keep in memory */ }
    const q = systemQuery();
    const sync = () => applyTheme(pref, resolveTheme(pref, q.matches));
    sync();
    if (pref !== 'system') return;
    q.addEventListener('change', sync);
    return () => q.removeEventListener('change', sync);
  }, [pref]);
  return [pref, setPref] as const;
}
