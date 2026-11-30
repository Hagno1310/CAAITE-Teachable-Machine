import { expect, test } from '@playwright/test';
import { shot } from './helpers';

// Launch splash (Splash.tsx). Automated browsers skip it, so these tests pretend not to be automated.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
});

test('the CAAITE mark builds in, then gets out of the way; the app is usable underneath', async ({ page }) => {
  await page.goto('/');
  const splash = page.getByTestId('splash');
  await expect(splash).toBeVisible();
  // Freeze the reveal at fixed moments (every animation paused at currentTime = t) and check what is built so far.
  // (Asserted on computed style: with SwiftShader, screenshots of paused compositor animations lag behind.)
  const at = (ms: number) => page.evaluate((ms) => {
    document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; });
    const o = (id: string) => Number(getComputedStyle(document.querySelector(`[data-testid=splash] #${id}`)!).opacity);
    return { swoosh: o('swoosh'), leg: o('leg-left'), crossbar: o('crossbar'), star: o('star') };
  }, ms);
  const start = await at(50);
  expect(start.swoosh).toBeLessThan(0.5);
  expect([start.leg, start.crossbar, start.star]).toEqual([0, 0, 0]); // nothing else yet
  const mid = await at(1150);
  expect([mid.swoosh, mid.leg]).toEqual([1, 1]); // swoosh, then the A rises
  expect(mid.star).toBe(0); // the star comes last
  await at(2100);
  await page.screenshot({ path: shot('splash-end-1440.png') });
  // The end frame is the whole mark at rest: every piece fully opaque, not transformed.
  const pieces = await page.evaluate(() => ['swoosh', 'leg-left', 'leg-inner', 'leg-right', 'crossbar', 'star']
    .map((id) => { const s = getComputedStyle(document.querySelector(`[data-testid=splash] #${id}`)!); return [id, s.opacity, s.transform]; }));
  for (const [id, opacity, transform] of pieces) {
    expect(opacity, id).toBe('1');
    expect(['none', 'matrix(1, 0, 0, 1, 0, 0)'], id).toContain(transform); // identity: no leftover offset or scale
  }

  await page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  await expect(splash).toHaveCount(0, { timeout: 5_000 });
  await expect(page.getByRole('button', { name: /Dự án hình ảnh/ })).toBeVisible();
});

test('reduced motion: no splash at all', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByTestId('splash')).toHaveCount(0);
});
