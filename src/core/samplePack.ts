// Sample pack (GLOSSARY): a zip of one class's samples, to download and import again (FR-CLS-007, FR-SMP-006).
import { zipSync } from 'fflate';
import { safeUnzip, ZIP_LIMITS, type ZipError, type ZipLimits } from './zipSafety';

export type PackImage = { name: string; bytes: Uint8Array; type: string };
export type SkipReason = 'unsupported' | 'nested';
export type PackRead = { ok: true; images: PackImage[]; skipped: { name: string; reason: SkipReason }[] } | { ok: false; error: ZipError };

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp' };

export function writeSamplePack(jpegs: Uint8Array[]): Uint8Array {
  const files = Object.fromEntries(jpegs.map((b, i) => [`sample-${String(i + 1).padStart(4, '0')}.jpg`, b]));
  return zipSync(files, { level: 0 }); // JPEGs don't compress
}

/** Root-level PNG/JPG/BMP only; everything else is reported, never silently dropped. The pack is untrusted input. */
export function readSamplePack(bytes: Uint8Array, limits: ZipLimits = ZIP_LIMITS): PackRead {
  const zip = safeUnzip(bytes, limits);
  if (!zip.ok) return zip;
  const images: PackImage[] = [];
  const skipped: { name: string; reason: SkipReason }[] = [];
  for (const [name, data] of Object.entries(zip.files)) {
    if (name.endsWith('/')) continue; // a folder entry itself
    if (name.includes('/')) { skipped.push({ name, reason: 'nested' }); continue; }
    const ext = name.split('.').pop()!.toLowerCase();
    const type = Object.hasOwn(TYPES, ext) ? TYPES[ext] : undefined; // not inherited props like 'constructor'
    if (type) images.push({ name, bytes: data, type });
    else skipped.push({ name, reason: 'unsupported' });
  }
  return { ok: true, images, skipped };
}
