import { expect, test, type Page } from '@playwright/test';
import { pngs, expectNoHScroll } from './helpers';

// Seam (3) of #5: class management in the real UI.

async function openImageProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  await expect(page.getByRole('region', { name: 'Lớp 1' }).getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 60_000 });
}

test('add, rename (with duplicate check), disable, delete + undo', async ({ page }) => {
  await openImageProject(page);
  const regions = page.getByRole('region', { name: /^Lớp \d$/ });

  await page.getByRole('button', { name: 'Thêm lớp' }).click();
  await expect(page.getByRole('region', { name: 'Lớp 3' })).toBeVisible();

  // Rename Lớp 3 → duplicate of "lớp 1" (case-insensitive) is refused inline; Esc cancels; a new name sticks.
  const card3 = page.getByRole('region', { name: 'Lớp 3' });
  await card3.getByRole('button', { name: 'Lớp 3', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Tên lớp' });
  await input.fill('lớp 1');
  await input.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Đã có lớp tên này. Hãy chọn tên khác.');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await input.fill('abc');
  await input.press('Escape'); // cancels: the unmount blur must not save "abc"
  await expect(page.getByRole('region', { name: 'Lớp 3' })).toBeVisible();
  await card3.getByRole('button', { name: 'Lớp 3', exact: true }).click();
  await input.fill('  Cá vàng  ');
  await input.press('Enter');
  await expect(page.getByRole('region', { name: 'Cá vàng' })).toBeVisible();

  // Disable: Lớp 2 stops counting, so the Train reason changes to the remaining empty enabled class.
  await expect(page.getByText('Lớp “Lớp 1” chưa có mẫu nào.')).toBeVisible();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [200, 40, 40], 2, 'r'));
  await expect(card1.getByText('2 mẫu')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 2' }).click();
  await page.getByRole('menuitem', { name: 'Tạm tắt lớp' }).click();
  await expect(page.getByRole('region', { name: 'Lớp 2' }).getByText('Đã tắt')).toBeVisible();
  await expect(page.getByText('Lớp “Cá vàng” chưa có mẫu nào.')).toBeVisible();

  // Delete Lớp 2, then undo: it returns at its old position.
  await page.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 2' }).click();
  await page.getByRole('menuitem', { name: 'Xoá lớp' }).click();
  await expect(page.getByRole('region', { name: 'Lớp 2' })).toHaveCount(0);
  await expect(page.getByText('Đã xoá lớp “Lớp 2”.')).toBeVisible();
  await page.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(regions.nth(1)).toHaveAccessibleName('Lớp 2');
  expect(await page.getByRole('region').filter({ has: page.locator('header') }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))))
    .toEqual(['Lớp 1', 'Lớp 2', 'Cá vàng']);
});

test('remove all samples asks first with focus on Cancel; view all and delete one sample with undo', async ({ page }) => {
  test.setTimeout(120_000);
  await openImageProject(page);
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [40, 160, 60], 3, 'g'));
  await expect(card1.getByText('3 mẫu')).toBeVisible({ timeout: 60_000 });

  // D2: all samples; delete one, undo it.
  await card1.getByRole('button', { name: /Xem tất cả/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Tất cả mẫu — Lớp 1' });
  await expect(drawer.getByRole('listitem')).toHaveCount(3);
  await drawer.getByRole('button', { name: 'Xoá mẫu 2' }).click();
  await expect(drawer.getByRole('listitem')).toHaveCount(2);
  await drawer.getByRole('button', { name: 'Hoàn tác' }).click(); // usable while the modal drawer is open
  await expect(drawer.getByRole('listitem')).toHaveCount(3);
  await drawer.getByRole('button', { name: 'Xoá mẫu 1' }).click();
  await page.keyboard.press('Escape');
  await expect(card1.getByText('2 mẫu')).toBeVisible();
  await page.getByRole('button', { name: 'Hoàn tác' }).click(); // and after closing it
  await expect(card1.getByText('3 mẫu')).toBeVisible();

  // M2: confirmation, safe action focused by default, cancel keeps the samples, confirm clears them.
  await page.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 1' }).click();
  await page.getByRole('menuitem', { name: 'Xoá toàn bộ mẫu' }).click();
  const confirm = page.getByRole('dialog', { name: 'Xoá toàn bộ 3 mẫu của “Lớp 1”?' });
  await expect(confirm.getByRole('button', { name: 'Huỷ' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(confirm).toBeHidden();
  await expect(card1.getByText('3 mẫu')).toBeVisible();
  await page.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 1' }).click();
  await page.getByRole('menuitem', { name: 'Xoá toàn bộ mẫu' }).click();
  await confirm.getByRole('button', { name: 'Xoá mẫu' }).click();
  await expect(card1.getByText('0 mẫu')).toBeVisible();

  // Design gate: cards with menu open, the drawer and the confirm dialog at each width.
  // Enough samples that the strip's natural width exceeds a phone screen (it must clip, not widen the page).
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [40, 160, 60], 16, 'g2'));
  await expect(card1.getByText('16 mẫu')).toBeVisible({ timeout: 90_000 });
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await expectNoHScroll(page, `no horizontal scroll @${width}`);
    await page.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 1' }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/screens/S1-classes-${width}.png` });
    await page.keyboard.press('Escape');
    await card1.getByRole('button', { name: /Xem tất cả/ }).click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/screens/D2-${width}.png` });
    await page.keyboard.press('Escape');
  }
});
