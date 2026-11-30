// Sample pack (GLOSSARY): a zip of one class's samples, to download and import again (FR-CLS-007, FR-SMP-006).
import { strFromU8, strToU8, zipSync } from 'fflate';
import { SPECTROGRAM_SIZE, SPEECH } from './speech';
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

/** Audio packs (FR-SMP-013) carry this marker; anything without it (an image pack, a zip of .wav) is refused. */
const AUDIO_MARKER = 'ctm-audio-pack.json';
const audioMarker = { format: 'ctm-audio-pack', version: 1, frames: SPEECH.frames, bins: SPEECH.bins };

export type AudioPackRead = { ok: true; spectrograms: { name: string; data: Float32Array }[]; skipped: { name: string; reason: SkipReason }[] }
  | { ok: false; error: ZipError | 'notAudioPack' };

export function writeAudioPack(spectrograms: Float32Array[]): Uint8Array {
  const files: Record<string, Uint8Array> = { [AUDIO_MARKER]: strToU8(JSON.stringify(audioMarker)) };
  spectrograms.forEach((s, i) => { files[`sample-${String(i + 1).padStart(4, '0')}.bin`] = new Uint8Array(s.buffer.slice(s.byteOffset, s.byteOffset + s.byteLength)); });
  return zipSync(files);
}

/** Untrusted input: the marker must match this app's spectrogram geometry; each .bin must be exactly one spectrogram. */
export function readAudioPack(bytes: Uint8Array, limits: ZipLimits = ZIP_LIMITS): AudioPackRead {
  const zip = safeUnzip(bytes, limits);
  if (!zip.ok) return zip;
  let marker: unknown;
  try { marker = JSON.parse(strFromU8(zip.files[AUDIO_MARKER] ?? new Uint8Array())); } catch { return { ok: false, error: 'notAudioPack' }; }
  if (JSON.stringify(marker) !== JSON.stringify(audioMarker)) return { ok: false, error: 'notAudioPack' };
  const spectrograms: { name: string; data: Float32Array }[] = [];
  const skipped: { name: string; reason: SkipReason }[] = [];
  for (const [name, data] of Object.entries(zip.files).sort(([a], [b]) => a.localeCompare(b))) {
    if (name === AUDIO_MARKER || name.endsWith('/')) continue;
    if (name.includes('/')) { skipped.push({ name, reason: 'nested' }); continue; }
    if (!name.endsWith('.bin') || data.byteLength !== SPECTROGRAM_SIZE * 4) { skipped.push({ name, reason: 'unsupported' }); continue; }
    const spec = new Float32Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
    if (!spec.every(Number.isFinite)) { skipped.push({ name, reason: 'unsupported' }); continue; } // NaN would poison training
    spectrograms.push({ name, data: spec });
  }
  return { ok: true, spectrograms, skipped };
}
