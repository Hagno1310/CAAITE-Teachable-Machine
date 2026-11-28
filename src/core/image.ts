export const INPUT_SIZE = 224;

/** FR-SMP-004: the largest centred square of a w×h image, in source pixels. */
export function centreSquare(w: number, h: number): { sx: number; sy: number; size: number } {
  const size = Math.min(w, h);
  return { sx: Math.floor((w - size) / 2), sy: Math.floor((h - size) / 2), size };
}
