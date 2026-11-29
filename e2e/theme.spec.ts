import { expect, test } from '@playwright/test';

// #19. The OS preference comes from the project (dark / light); an explicit choice in Settings overrides it.
const canvas = { dark: 'rgb(11, 12, 14)', light: 'rgb(245, 245, 246)' };

test('follows the system theme, a choice in Settings applies at once and survives a reload', async ({ page }, info) => {
  const system = info.project.name as 'dark' | 'light';
  const other = system === 'dark' ? 'light' : 'dark';
  await page.goto('/');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', system);
  await expect(page.locator('body')).toHaveCSS('background-color', canvas[system]);

  await page.getByRole('button', { name: 'Cài đặt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Cài đặt' });
  await expect(dialog.getByRole('radio', { name: 'Theo hệ thống' })).toBeChecked(); // default
  await dialog.getByText(other === 'light' ? 'Sáng' : 'Tối', { exact: true }).click();
  await expect(html).toHaveAttribute('data-theme', other);
  await expect(page.locator('body')).toHaveCSS('background-color', canvas[other]);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', canvas[other] === canvas.light ? '#f5f5f6' : '#0b0c0e');

  // Set before the first paint on reload (theme-boot.js), not after React mounts.
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(other);
  await expect(page.locator('body')).toHaveCSS('background-color', canvas[other]);

  await page.getByRole('button', { name: 'Cài đặt' }).click();
  await dialog.getByText('Theo hệ thống').click();
  await expect(html).toHaveAttribute('data-theme', system);
});

test('on "system", an OS switch while the app is open follows immediately', async ({ page }, info) => {
  const system = info.project.name as 'dark' | 'light';
  const other = system === 'dark' ? 'light' : 'dark';
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', system);
  await page.emulateMedia({ colorScheme: other });
  await expect(page.locator('html')).toHaveAttribute('data-theme', other);
});
