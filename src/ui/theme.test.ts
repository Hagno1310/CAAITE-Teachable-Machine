import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { resolveTheme, storedPreference } from './theme';

// WCAG 2.x contrast, from the colours actually shipped in theme.css (DESIGN.md §2, #19).
const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
function palette(block: 'dark' | 'light'): Record<string, string> {
  const dark = css.slice(css.indexOf('@theme {'));
  const src = block === 'light' ? css.slice(css.indexOf(":root[data-theme='light'] {")) : dark;
  const body = src.slice(0, src.indexOf('}'));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)) out[m[1]] = m[2];
  if (block === 'dark') { // class and chart colours live in the `@theme static` block
    const st = css.slice(css.indexOf('@theme static {'));
    for (const m of st.slice(0, st.indexOf('}')).matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)) out[m[1]] = m[2];
  }
  return out;
}
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** color-mix(in srgb, a pct%, b) */
const mix = (a: string, b: string, pct: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * pct / 100 + parseInt(b.slice(i, i + 2), 16) * (1 - pct / 100)).toString(16).padStart(2, '0')).join('');
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe.each(['dark', 'light'] as const)('%s palette', (theme) => {
  const p = palette(theme);
  const text = ['fg', 'soft', 'subtle', 'muted', 'accent-soft', 'danger', 'success'];
  it.each(text)('text %s is >= 4.5:1 on canvas, surface and raised', (tok) => {
    for (const bg of ['canvas', 'surface', 'raised']) expect(contrast(p[tok], p[bg]), `${tok} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });
  it('the primary button text is >= 4.5:1 on its fill', () => expect(contrast(p['on-cta'], p.cta)).toBeGreaterThanOrEqual(4.5));
  it('confusion-matrix cells: fg text on 52-80% accent, soft text on 15-50% (ModelInsights)', () => {
    for (const pct of [52, 80]) expect(contrast(p.fg, mix(p.accent, p.surface, pct)), `fg on ${pct}%`).toBeGreaterThanOrEqual(4.5);
    for (const pct of [15, 50]) expect(contrast(p.soft, mix(p.accent, p.surface, pct)), `soft on ${pct}%`).toBeGreaterThanOrEqual(4.5);
  });
  it.each(['accent', 'chart-test', 'class-1', 'class-2', 'class-3', 'class-4', 'class-5', 'class-6', 'class-7', 'class-8'])(
    'UI colour %s is >= 3:1 on the surface', (tok) => expect(contrast(p[tok], p.surface)).toBeGreaterThanOrEqual(3));
});

describe('resolveTheme', () => {
  it('an explicit choice wins; "system" follows the OS', () => {
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
  });
  it('anything unknown in storage means "system"', () => {
    expect(storedPreference('light')).toBe('light');
    expect(storedPreference(null)).toBe('system');
    expect(storedPreference('purple')).toBe('system');
  });
});
