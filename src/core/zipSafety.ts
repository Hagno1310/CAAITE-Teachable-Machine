// Untrusted zip input (NFR-SEC-003): the directory is checked before anything is extracted.
import { unzipSync } from 'fflate';

/** FR-SMP-006 limits. */
export const ZIP_LIMITS = { maxEntries: 10_000, maxTotalBytes: 500 * 1024 * 1024 };
export type ZipLimits = typeof ZIP_LIMITS;
export type ZipError = 'corrupt' | 'unsafe' | 'tooLarge';

/** A zip entry name we are willing to read: relative, forward slashes, no `..` segment, no drive letter. */
const safePath = (name: string) => !name.startsWith('/') && !/^[a-zA-Z]:/.test(name) && !name.includes('\\') && !name.split('/').includes('..');

/** Extracts a zip only if every entry name is safe and the entry count and declared size are within limits. */
export function safeUnzip(bytes: Uint8Array, limits: ZipLimits = ZIP_LIMITS): { ok: true; files: Record<string, Uint8Array> } | { ok: false; error: ZipError } {
  let entries = 0, total = 0, unsafe = false;
  try {
    unzipSync(bytes, { filter: (f) => { entries++; total += f.originalSize; if (!safePath(f.name)) unsafe = true; return false; } });
  } catch {
    return { ok: false, error: 'corrupt' };
  }
  if (unsafe) return { ok: false, error: 'unsafe' };
  if (entries > limits.maxEntries || total > limits.maxTotalBytes) return { ok: false, error: 'tooLarge' };
  try {
    return { ok: true, files: unzipSync(bytes) };
  } catch {
    return { ok: false, error: 'corrupt' };
  }
}
