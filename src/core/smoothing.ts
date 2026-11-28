/** DESIGN.md --lerp-confidence: confidence bars ease towards the latest prediction instead of jumping per frame. */
export const LERP_CONFIDENCE = 0.25;

export function smoothTowards(current: readonly number[], target: readonly number[], k = LERP_CONFIDENCE): number[] {
  if (current.length !== target.length) return [...target];
  return target.map((t, i) => current[i] + (t - current[i]) * k);
}
