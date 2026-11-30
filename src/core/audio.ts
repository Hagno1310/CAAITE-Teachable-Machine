// Audio projects (#14): recordings are cut into 1-second samples (FR-SMP-011).

/** Whole `size`-long chunks of `recording`, in order, as copies. An unfinished tail is dropped (FR-SMP-012). */
export function splitChunks(recording: Float32Array, size: number): Float32Array[] {
  const out: Float32Array[] = [];
  for (let at = 0; at + size <= recording.length; at += size) out.push(recording.slice(at, at + size));
  return out;
}
