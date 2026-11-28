import { expect, test, type Page } from '@playwright/test';

// Seam (6): upload → train → preview by file, fully offline with the bundled MobileNet.

/** Noisy solid-colour PNGs made in the page (no fixture files to keep in sync). */
async function pngs(page: Page, rgb: [number, number, number], count: number, prefix: string) {
  const data = await page.evaluate(async ({ rgb, count }) => {
    const out: string[] = [];
    for (let i = 0; i < count; i++) {
      const c = document.createElement('canvas');
      c.width = 320; c.height = 240; // non-square on purpose: exercises the centre crop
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
  }, { rgb, count });
  return data.map((b64, i) => ({ name: `${prefix}-${i}.png`, mimeType: 'image/png', buffer: Buffer.from(b64, 'base64') }));
}

test('an Image project trains on uploaded images and previews a file offline', async ({ page }) => {
  test.setTimeout(180_000);
  const external: string[] = [];
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('http://localhost:4173/')) return route.continue();
    external.push(url);
    return route.abort();
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();

  const train = page.getByRole('button', { name: 'Huấn luyện mô hình' });
  await expect(train).toBeDisabled();
  await expect(page.getByText('Lớp “Lớp 1” chưa có mẫu nào.')).toBeVisible();

  const red = await pngs(page, [220, 40, 40], 6, 'red');
  const blue = await pngs(page, [40, 60, 220], 6, 'blue');
  const notAnImage = { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') };

  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 60_000 }); // base model loaded
  await card1.locator('input[type=file]').setInputFiles([...red, notAnImage]);
  await expect(card1.getByText('6 mẫu')).toBeVisible({ timeout: 60_000 });
  await expect(card1.getByText(/Đã bỏ qua 1 tệp/)).toBeVisible();
  await card2.locator('input[type=file]').setInputFiles(blue);
  await expect(card2.getByText('6 mẫu')).toBeVisible({ timeout: 60_000 });

  await expect(train).toBeEnabled();
  await train.click();
  await expect(page.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });

  await page.getByRole('radio', { name: 'Tệp ảnh' }).click();
  const [probe] = await pngs(page, [210, 50, 45], 1, 'probe');
  await page.getByRole('region', { name: 'Chạy thử' }).locator('input[type=file]').setInputFiles(probe);
  const bars = page.getByTestId('confidence');
  await expect(bars).toHaveCount(2);
  const pct = async (i: number) => Number((await bars.nth(i).locator('span').last().textContent())!.replace('%', ''));
  expect(await pct(0)).toBeGreaterThan(await pct(1));

  expect(external, 'no request may leave the app').toEqual([]);

  // Design gate step 4: the populated workspace at each width (same state, re-laid out).
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasHScroll, `no horizontal scroll @${width}`).toBe(false);
    await page.screenshot({ path: `test-results/screens/S1-${width}.png`, fullPage: true });
  }
});
