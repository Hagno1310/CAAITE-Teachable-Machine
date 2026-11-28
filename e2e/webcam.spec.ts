import { expect, test, type Locator, type Page } from '@playwright/test';

// Seam (5): webcam capture and live preview with Chromium's fake camera (see playwright.config.ts).

async function openImageProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  await expect(page.getByRole('region', { name: 'Lớp 1' }).getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 60_000 });
}

const sampleCount = async (card: Locator) => Number((await card.locator('header span').last().textContent())!.replace(/\D/g, ''));

/** Holds the record button until the card has more than one sample: proves continuous capture without timing assumptions. */
async function holdUntilSamples(page: Page, card: Locator, via: 'mouse' | 'keyboard') {
  const hold = card.getByRole('button', { name: 'Giữ để ghi' });
  await expect(hold).toBeVisible({ timeout: 15_000 });
  if (via === 'mouse') { await hold.hover(); await page.mouse.down(); } else { await hold.focus(); await page.keyboard.down(' '); }
  await expect.poll(() => sampleCount(card), { timeout: 60_000 }).toBeGreaterThan(1);
  if (via === 'mouse') await page.mouse.up(); else await page.keyboard.up(' ');
}

test('records samples by holding the button (mouse and keyboard), trains, and previews live from the webcam', async ({ page }) => {
  test.setTimeout(180_000);
  await openImageProject(page);
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });

  await card1.getByRole('button', { name: 'Webcam' }).click();
  // Video offset inside its card (scroll-independent: hovering the button may scroll the page).
  // Waits for running animations first: the capture frame's entrance transform would skew the first reading.
  const videoOffset = () => card1.locator('video').evaluate(async (v) => {
    await Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished));
    return v.getBoundingClientRect().top - v.closest('section')!.getBoundingClientRect().top;
  });
  await expect(card1.getByRole('button', { name: 'Giữ để ghi' })).toBeVisible({ timeout: 15_000 });
  const offsetBefore = await videoOffset();
  await holdUntilSamples(page, card1, 'mouse');
  expect(await videoOffset(), 'new samples must not push the camera frame down').toBe(offsetBefore);
  const afterRelease = await sampleCount(card1);
  await page.waitForTimeout(2000);
  expect(await sampleCount(card1), 'no samples after release').toBeLessThanOrEqual(afterRelease + 1); // one frame may still be embedding

  await card2.getByRole('button', { name: 'Webcam' }).click(); // opening another card's capture closes the first
  await expect(card1.getByRole('button', { name: 'Giữ để ghi' })).toHaveCount(0);
  await holdUntilSamples(page, card2, 'keyboard');

  await page.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(page.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });

  const preview = page.getByRole('region', { name: 'Chạy thử' });
  const bars = preview.getByTestId('confidence');
  await expect(bars).toHaveCount(2, { timeout: 30_000 });
  const total = async () => {
    const t = await bars.locator(':scope > span:last-child').allTextContents();
    return t.reduce((a, s) => a + Number(s.replace('%', '')), 0);
  };
  await expect.poll(total, { timeout: 10_000 }).toBeGreaterThanOrEqual(98); // smoothed bars converge to a distribution

  for (const width of [1440, 1024, 390]) { // design gate: capture frame open + live preview
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), `no horizontal scroll @${width}`).toBe(false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/screens/S1-webcam-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  await preview.getByRole('button', { name: 'Tắt camera' }).click();
  await expect(preview.getByText('Camera đang tắt.')).toBeVisible();
  await expect(bars).toHaveCount(0);
});

test('a refused camera shows how to recover, and uploading still works (FR-DEV-001)', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
  });
  await openImageProject(page);
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  await card1.getByRole('button', { name: 'Webcam' }).click();
  await expect(card1.getByRole('alert')).toContainText('chưa được phép dùng camera');
  await expect(card1.getByRole('button', { name: 'Thử lại' })).toBeVisible();
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled();
});

test('losing the camera mid-recording stops, keeps the samples and says so (FR-SMP-009)', async ({ page }) => {
  test.setTimeout(120_000);
  await openImageProject(page);
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  await card1.getByRole('button', { name: 'Webcam' }).click();
  const hold = card1.getByRole('button', { name: 'Giữ để ghi' });
  await expect(hold).toBeVisible({ timeout: 15_000 });
  await hold.hover();
  await page.mouse.down();
  await expect.poll(() => sampleCount(card1), { timeout: 30_000 }).toBeGreaterThan(0);
  await page.evaluate(() => {
    const v = document.querySelector('video')!;
    (v.srcObject as MediaStream).getVideoTracks()[0].dispatchEvent(new Event('ended'));
  });
  await page.mouse.up();
  await expect(page.getByText(/Mất kết nối camera/)).toBeVisible();
  await expect(card1.getByRole('button', { name: 'Webcam' })).toBeVisible(); // capture closed
  expect(await sampleCount(card1)).toBeGreaterThan(0);
});
