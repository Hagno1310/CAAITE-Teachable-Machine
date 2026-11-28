// File access (IF-04). Chromium and Electron offer the File System Access API: a save keeps a handle so Ctrl+S
// overwrites the same file. Elsewhere (and when the picker is unavailable) fall back to a download / file input.
// Android uses the Share sheet instead (FR-EXP-005).
import { isNativeAndroid, shareFile } from './device';

type FileHandle = { name: string; createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>; getFile(): Promise<File> };
type PickerWindow = Window & {
  showSaveFilePicker?: (o: object) => Promise<FileHandle>;
  showOpenFilePicker?: (o: object) => Promise<FileHandle[]>;
};
export type SaveTarget = { name: string; handle?: FileHandle };

const picker = () => window as PickerWindow;
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const types = (ext: string, description: string) => [{ description, accept: { 'application/octet-stream': [`.${ext}`] } }];

/**
 * Saves `data`. With `target.handle` it overwrites that file (Ctrl+S); otherwise asks where (Save as).
 * Returns where it was saved, or null when the user cancelled. Throws on a write failure (FR-PRJ-008).
 */
export async function saveFile(data: Uint8Array, suggestedName: string, ext: string, description: string, target?: SaveTarget): Promise<SaveTarget | null> {
  if (isNativeAndroid()) return (await shareFile(data, suggestedName)) ? { name: suggestedName } : null;
  const blob = new Blob([data as BlobPart], { type: 'application/octet-stream' });
  const w = picker();
  if (target?.handle || w.showSaveFilePicker) {
    let handle = target?.handle;
    if (!handle) {
      try { handle = await w.showSaveFilePicker!({ suggestedName, types: types(ext, description) }); } catch (e) { if (isAbort(e)) return null; throw e; }
    }
    const out = await handle.createWritable();
    await out.write(blob);
    await out.close();
    return { name: handle.name, handle };
  }
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href: url, download: suggestedName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { name: suggestedName };
}

/** Asks for one file. Returns null when the user cancelled. */
export async function openFile(ext: string, description: string): Promise<{ file: File; handle?: FileHandle } | null> {
  const w = picker();
  if (w.showOpenFilePicker) {
    try {
      const [handle] = await w.showOpenFilePicker({ multiple: false, types: types(ext, description) });
      return { file: await handle.getFile(), handle };
    } catch {
      // Cancelled, or refused (no user activation / a picker already open): an <input> click would be ignored too
      // and its promise could never settle, so report "nothing chosen".
      return null;
    }
  }
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: `.${ext}` });
    input.addEventListener('change', () => { const file = input.files?.[0]; resolve(file ? { file } : null); });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}
