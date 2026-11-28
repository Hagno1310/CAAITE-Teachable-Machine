// Autosave storage (ADR-0005): the open project as .tmc bytes in IndexedDB, so recovery reuses the project-file
// reader and its migrations (FR-REC-003). Each workspace session writes and deletes only its own record, so two
// windows (or a new project opened before the recovery prompt) never wipe each other's unsaved work.

export type AutosaveRecord = { savedAt: number; name: string; classes: number; samples: number; bytes: Uint8Array };

const DB = 'ctm';
const STORE = 'autosave';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = d.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req.result);
      t.onerror = t.onabort = () => reject(t.error ?? req.error);
    });
  } finally {
    d.close();
  }
}

/** Rejects on failure (e.g. QuotaExceededError) so the caller can warn. */
export const putAutosave = (key: string, r: AutosaveRecord) => tx('readwrite', (s) => s.put(r, key)).then(() => undefined);
export const deleteAutosave = (key: string) => tx('readwrite', (s) => s.delete(key)).then(() => undefined, () => undefined);

/** The most recent autosave left by any session (FR-REC-002). */
export async function latestAutosave(): Promise<{ key: string; record: AutosaveRecord } | undefined> {
  try {
    const [keys, records] = await Promise.all([
      tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()),
      tx<AutosaveRecord[]>('readonly', (s) => s.getAll()),
    ]);
    let best: { key: string; record: AutosaveRecord } | undefined;
    records.forEach((record, i) => {
      if (record && typeof record === 'object' && (!best || (record.savedAt ?? 0) > best.record.savedAt)) best = { key: String(keys[i]), record };
    });
    return best;
  } catch {
    return undefined;
  }
}

/** FR-REC-004: usage/quota when the browser reports them. */
export async function storageEstimate(): Promise<{ usage?: number; quota?: number }> {
  try { return (await navigator.storage?.estimate?.()) ?? {}; } catch { return {}; }
}
export function requestPersistentStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
