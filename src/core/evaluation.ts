// "Under the hood" numbers (FR-TRN-012), computed on the 15% test split.

/** rows = actual class, columns = predicted class. */
export function confusionMatrix(actual: readonly number[], predicted: readonly number[], n: number): number[][] {
  const m = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  actual.forEach((a, i) => { m[a][predicted[i]]++; });
  return m;
}

/** FR-TRN-003: correct / total per actual class; null ("N/A") when the class had no test samples. */
export const perClassAccuracy = (m: readonly number[][]): (number | null)[] =>
  m.map((row, i) => {
    const total = row.reduce((a, b) => a + b, 0);
    return total ? row[i] / total : null;
  });
