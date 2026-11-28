// Native Android capabilities the WebView lacks (#12). Everything here is a no-op off Android.
import { Capacitor } from '@capacitor/core';

/** The Capacitor app on Android (not a browser that happens to run on Android). */
export const isNativeAndroid = () => Capacitor.getPlatform() === 'android';

/** FR-TRN-010: keep the screen on while training. Best effort: a failure only means the screen may dim. */
export async function keepAwake(on: boolean) {
  if (!isNativeAndroid()) return;
  try {
    const { KeepAwake } = await import('@capacitor-community/keep-awake');
    await (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep());
  } catch { /* ignore */ }
}

function toBase64(data: Uint8Array) {
  let s = '';
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * FR-EXP-005: hands a file to the system Share sheet (Files, Drive, …) via a copy in the app cache.
 * Returns false when the user dismissed the sheet.
 */
export async function shareFile(data: Uint8Array, name: string): Promise<boolean> {
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  await Filesystem.rmdir({ path: 'share', directory: Directory.Cache, recursive: true }).catch(() => {});
  const { uri } = await Filesystem.writeFile({ path: `share/${name}`, data: toBase64(data), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ title: name, files: [uri] });
    return true;
  } catch (e) {
    if (/cancel/i.test(e instanceof Error ? e.message : String(e))) return false;
    throw e;
  }
}
