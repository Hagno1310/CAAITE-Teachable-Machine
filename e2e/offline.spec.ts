import { expect, test } from '@playwright/test';
import { pngs } from './helpers';

// #15 NFR-SEC-001: the app makes no network connection at runtime. Every request the page or its workers make, across
// opening all three project types (their base models) and, on Image, training, the webcam preview, saving and exporting,
// stays on the app's own origin.
// (The packaged apps add their own guard: Electron cancels any non-file request, see electron/main.cjs.)

test('no request leaves the app origin: open Image/Pose/Audio, train, preview, save, export', async ({ page, context, baseURL }) => {
  test.setTimeout(240_000);
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; }); // save = download
  const origin = new URL(baseURL!).origin;
  // The network is cut for everything but the app itself, so each step below also proves it works offline.
  await context.route((u) => u.origin !== origin, (r) => r.abort('internetdisconnected'));
  const urls: string[] = [];
  context.on('request', (r) => urls.push(r.url()));

  for (const type of ['tư thế', 'âm thanh']) {
    await page.goto('/');
    await page.getByRole('button', { name: new RegExp(`Dự án ${type}`) }).click();
    await expect(page.locator('html[data-inference]')).toHaveCount(1, { timeout: 90_000 }); // base model loaded
  }

  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const c1 = page.getByRole('region', { name: 'Lớp 1' }), c2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(c1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await c1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 4, 'r'));
  await c2.locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 4, 'b'));
  await expect(c2.getByText('4 mẫu')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(page.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });
  const preview = page.getByRole('region', { name: 'Chạy thử' });
  await expect(preview.getByTestId('confidence').first()).toBeVisible({ timeout: 30_000 });
  await page.locator('body').click({ position: { x: 5, y: 300 } }); // focus the page so Ctrl+S reaches the app
  await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  await preview.getByRole('button', { name: 'Xuất mô hình' }).click();
  await Promise.all([page.waitForEvent('download'), page.getByRole('dialog', { name: 'Xuất mô hình' }).getByRole('button', { name: 'Tải gói mô hình (.zip)' }).click()]);

  expect(urls.length).toBeGreaterThan(10); // the recorder saw the app load its models
  expect(urls.filter((u) => !u.startsWith(origin) && !/^(data|blob):/.test(u))).toEqual([]);
});
