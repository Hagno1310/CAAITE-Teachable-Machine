import { expect, test, type Page } from '@playwright/test';
import { pngs } from './helpers';

// #17 / ADR-0006: the base model runs in a Web Worker; without OffscreenCanvas the app falls back to the main thread.
async function imageFlow(page: Page) {
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 4, 'r'));
  await card2.locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 4, 'b'));
  await expect(card1.getByText('4 mẫu')).toBeVisible({ timeout: 90_000 });
  await expect(card2.getByText('4 mẫu')).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(page.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });
  const preview = page.getByRole('region', { name: 'Chạy thử' });
  await preview.getByRole('radio', { name: 'Tệp ảnh' }).click();
  await preview.locator('input[type=file]').setInputFiles(await pngs(page, [210, 50, 50], 1, 'probe', [224, 224]));
  await expect(preview.getByTestId('confidence')).toHaveCount(2, { timeout: 30_000 });
  const pct = (await preview.getByTestId('confidence').locator(':scope > span:last-child').allTextContents()).map((s) => Number(s.replace('%', '')));
  expect(pct[0]).toBeGreaterThan(pct[1]); // reddish probe → class 1
}

test('the base model runs in the inference worker by default', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await imageFlow(page);
  await expect(page.locator('html')).toHaveAttribute('data-inference', 'worker');
});

test('without OffscreenCanvas the same flow runs on the main thread (fallback)', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => { delete (window as { OffscreenCanvas?: unknown }).OffscreenCanvas; });
  await page.goto('/');
  await imageFlow(page);
  await expect(page.locator('html')).toHaveAttribute('data-inference', 'main');
});
