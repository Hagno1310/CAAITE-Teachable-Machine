/** Fills `{name}` placeholders: fmt('Lớp {n}', { n: 2 }) → 'Lớp 2'. */
export const fmt = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
