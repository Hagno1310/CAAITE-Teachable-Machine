import { expect, test } from '@playwright/test';
import { expectNoHScroll, pngs } from './helpers';

// Seam (3) of #11: "Under the hood" after a real training run.
test('under the hood shows the epoch curves, accuracy per class (N/A without test samples) and the confusion matrix', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card = (n: string) => page.getByRole('region', { name: n });
  await expect(card('Lớp 1').getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await page.getByRole('button', { name: 'Thêm lớp' }).click();
  await card('Lớp 1').locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 7, 'r'));
  await expect(card('Lớp 1').getByText('7 mẫu')).toBeVisible({ timeout: 90_000 });
  await card('Lớp 2').locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 7, 'b'));
  await expect(card('Lớp 2').getByText('7 mẫu')).toBeVisible({ timeout: 90_000 });
  await card('Lớp 3').locator('input[type=file]').setInputFiles(await pngs(page, [40, 200, 60], 3, 'g'));
  await expect(card('Lớp 3').getByText('3 mẫu')).toBeVisible({ timeout: 90_000 });

  const train = page.getByRole('region', { name: 'Huấn luyện' });
  await expect(train.getByRole('button', { name: 'Bên trong mô hình' })).toBeDisabled(); // no model yet
  await train.getByRole('button', { name: 'Thiết lập' }).click();
  await train.getByRole('spinbutton', { name: /^Epochs/ }).fill('12');
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });

  await train.getByRole('button', { name: 'Bên trong mô hình' }).click();
  const d1 = page.getByRole('dialog', { name: 'Bên trong mô hình' });
  await expect(d1.getByRole('img', { name: /Độ chính xác theo epoch: 12 epoch/ })).toBeVisible();
  await expect(d1.getByRole('img', { name: /Loss theo epoch: 12 epoch/ })).toBeVisible();

  // 7 samples → floor(15%) = 1 test sample for Lớp 1 and 2; Lớp 3 (3 samples) has none → N/A.
  const rows = d1.getByTestId('perclass-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(2)).toContainText('N/A');
  await expect(rows.nth(0)).toContainText(/\d+%/);

  const cells = d1.getByTestId('confusion').locator('tbody td');
  await expect(cells).toHaveCount(9);
  for (const text of await cells.allTextContents()) expect(text).toMatch(/^\d+$/); // a number in every cell

  // Accessible alternative: each chart as a table, one row per epoch.
  await d1.getByText('Xem dạng bảng').first().click();
  await expect(d1.locator('details').first().locator('tbody tr')).toHaveCount(12);

  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/D1-1440.png' });
  await d1.getByRole('img', { name: /Độ chính xác/ }).hover({ position: { x: 200, y: 60 } });
  await page.screenshot({ path: 'test-results/screens/D1-hover-1440.png' });
  await d1.getByTestId('confusion').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/D1-confusion-1440.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHScroll(page, '@390');
  await page.screenshot({ path: 'test-results/screens/D1-390.png' });
});
