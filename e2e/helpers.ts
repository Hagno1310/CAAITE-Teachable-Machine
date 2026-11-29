import { test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/** Design-gate screenshot path, one folder per project (dark / light) so the themes do not overwrite each other. */
export const shot = (name: string) => `test-results/screens/${test.info().project.name}/${name}`;

/** Noisy solid-colour PNGs made in the page (no fixture files to keep in sync). */
export async function pngs(page: Page, rgb: [number, number, number], count: number, prefix: string, size: [number, number] = [320, 240]) {
  const data = await page.evaluate(async ({ rgb, count, size }) => {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const c = document.createElement('canvas');
      [c.width, c.height] = size;
      const ctx = c.getContext('2d')!;
      const img = ctx.createImageData(c.width, c.height);
      for (let p = 0; p < img.data.length; p += 4) {
        const n = (Math.random() - 0.5) * 60;
        img.data[p] = rgb[0] + n; img.data[p + 1] = rgb[1] + n; img.data[p + 2] = rgb[2] + n; img.data[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      out.push(c.toDataURL('image/png').split(',')[1]);
    }
    return out;
  }, { rgb, count, size });
  return data.map((b64, i) => ({ name: `${prefix}-${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }));
}

/** No horizontal page scroll; on failure the message names the overflowing elements (after animations settle). */
export async function expectNoHScroll(page: Page, label: string) {
  const offenders = await page.evaluate(async () => {
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    if (document.documentElement.scrollWidth <= window.innerWidth) return [];
    return [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5)
      .map((e) => `${e.tagName.toLowerCase()}[${e.getAttribute('aria-label') ?? ''}].${String(e.className).slice(0, 50)} right=${Math.round(e.getBoundingClientRect().right)}`)
      .slice(0, 8);
  });
  if (offenders.length) throw new Error(`horizontal scroll ${label}:\n${offenders.join('\n')}`);
}

/** Square crops of a fixture photo (e2e/fixtures, public domain) at horizontal offsets 0..1 — distinct samples of one pose. */
export async function poseCrops(page: Page, fixture: 'pose-arms-up' | 'pose-arms-down', offsets: number[], prefix: string = fixture) {
  const b64 = readFileSync(new URL(`./fixtures/${fixture}.jpg`, import.meta.url)).toString('base64');
  const data = await page.evaluate(async ({ b64, offsets }) => {
    const img = new Image();
    img.src = `data:image/jpeg;base64,${b64}`;
    await img.decode();
    const s = Math.min(img.width, img.height);
    return offsets.map((fx) => {
      const c = Object.assign(document.createElement('canvas'), { width: 224, height: 224 });
      c.getContext('2d')!.drawImage(img, (img.width - s) * fx, (img.height - s) * fx, s, s, 0, 0, 224, 224);
      return c.toDataURL('image/png').split(',')[1];
    });
  }, { b64, offsets });
  return data.map((d, i) => ({ name: `${prefix}-${i}.png`, mimeType: 'image/png', buffer: Buffer.from(d, 'base64') }));
}
