import { expect, test } from '@playwright/test';
import { expectNoHScroll, pngs } from './helpers';

// #18: desktop data-flow layout — one line per class into Training, Training → Preview, sticky centred columns.

test('desktop workspace reads as a flow: classes → Training → Preview', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  await expect(page.getByRole('region', { name: 'Lớp 1' }).getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 60_000 });

  const lines = page.getByTestId('flow-lines');
  await expect(lines.locator('g')).toHaveCount(2); // one per class
  await page.screenshot({ path: 'test-results/screens/S1-flow-empty-1440.png' });

  // Five classes: the list scrolls, Training stays vertically centred and every class keeps its line.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Thêm lớp' }).click();
  await expect(lines.locator('g')).toHaveCount(5);
  const centre = async () => {
    const b = (await page.getByRole('region', { name: 'Huấn luyện' }).boundingBox())!;
    return b.y + b.height / 2;
  };
  const before = await centre();
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(300);
  expect(Math.abs((await centre()) - before), 'Training stays centred while the class list scrolls').toBeLessThan(2);
  await page.screenshot({ path: 'test-results/screens/S1-flow-5classes-scrolled-1440.png' });
  await page.mouse.wheel(0, -2000);

  // Train with two classes (others disabled → dashed lines), then the hand-off line lights up.
  for (const n of [3, 4, 5]) {
    await page.getByRole('button', { name: `Tuỳ chọn lớp: Lớp ${n}` }).click();
    await page.getByRole('menuitem', { name: 'Tạm tắt lớp' }).click();
  }
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 4, 'r'));
  await card2.locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 4, 'b'));
  await expect(card2.getByText('4 mẫu')).toBeVisible({ timeout: 60_000 });
  await expect(card1.getByText('4 mẫu')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await page.screenshot({ path: 'test-results/screens/S1-flow-training-1440.png' });
  await expect(page.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('region', { name: 'Chạy thử' }).getByRole('button', { name: 'Xuất mô hình' })).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/screens/S1-flow-trained-1440.png' });

  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await expectNoHScroll(page, `@${width}`);
    await page.screenshot({ path: `test-results/screens/S1-flow-${width}.png`, fullPage: width === 390 });
  }
  await expect(lines).toHaveCount(0); // no lines below 1024 px
});
