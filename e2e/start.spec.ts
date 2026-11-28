import { expect, test } from '@playwright/test';

// Seam (4): the real app in a browser. Electron/Android packaging is verified by the CI build jobs.

test('S0 shows the start screen in Vietnamese by default', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dạy máy tính nhận biết thế giới của bạn');
  await expect(page.getByRole('button', { name: /Dự án hình ảnh/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
});

test('switching to English applies immediately and survives a reload (FR-SET-001)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await page.getByText('English').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Teach your computer to recognise your world');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Teach your computer to recognise your world');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('settings dialog works from the keyboard and returns focus (NFR-A11Y-004)', async ({ page }) => {
  await page.goto('/');
  const opener = page.getByRole('button', { name: 'Cài đặt' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Cài đặt' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/Không phải sản phẩm của Google/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test('choosing a project type opens the workspace and can go back', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  await expect(page.getByText('Không gian làm việc đang được xây dựng.')).toBeVisible();
  await page.getByRole('button', { name: 'Về màn hình bắt đầu' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

// Design gate step 4: screenshots per width, uploaded as CI artifacts (not pixel-compared).
for (const width of [1440, 1024, 390]) {
  test(`screenshot S0 @${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const hasHScroll = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(hasHScroll, 'no horizontal scroll').toBe(false);
    await page.screenshot({ path: `test-results/screens/S0-${width}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Cài đặt' }).click();
    await page.screenshot({ path: `test-results/screens/M4-${width}.png` });
  });
}
