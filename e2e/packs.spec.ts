import { expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { pngs } from './helpers';

// Seam (3) of #10: sample packs through the real UI (download fallback, as in project-file.spec).
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
});

test('a class’s sample pack downloads and imports into another class; a mixed zip is reported file by file', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [200, 60, 60], 3, 'r'));
  await expect(card1.getByText('3 mẫu')).toBeVisible({ timeout: 90_000 });

  // Download Lớp 1's pack (FR-CLS-007)…
  await page.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 1' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Tải gói mẫu (.zip)' }).click()]);
  expect(download.suggestedFilename()).toBe('Lop 1.zip');
  const pack = readFileSync((await download.path())!);

  // …and import it into Lớp 2: every sample arrives.
  await card2.locator('input[type=file]').setInputFiles({ name: 'Lop 1.zip', mimeType: 'application/zip', buffer: pack });
  await expect(card2.getByText('3 mẫu')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Đã thêm 3, bỏ qua 0.').last()).toBeVisible(); // the upload into Lớp 1 left the same report

  // A mixed zip: 2 images taken; a text file and an image in a subfolder skipped, each with its reason (FR-SMP-005/006).
  const [img] = await pngs(page, [60, 200, 60], 1, 'g', [224, 224]);
  const mixed = Buffer.from(zipSync({
    'a.png': new Uint8Array(img.buffer), 'b.png': new Uint8Array(img.buffer),
    'readme.txt': strToU8('hello'), 'extra/c.png': new Uint8Array(img.buffer),
  }));
  await card2.locator('input[type=file]').setInputFiles({ name: 'mixed.zip', mimeType: 'application/zip', buffer: mixed });
  await expect(card2.getByText('5 mẫu')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Đã thêm 2, bỏ qua 2.')).toBeVisible();
  await page.getByRole('button', { name: 'Chi tiết' }).click();
  const report = page.getByRole('dialog', { name: 'Tệp bị bỏ qua — Lớp 2' });
  await expect(report.getByRole('listitem')).toHaveCount(2);
  await expect(report).toContainText('mixed.zip/readme.txt');
  await expect(report).toContainText('Không phải ảnh PNG, JPG hoặc BMP');
  await expect(report).toContainText('mixed.zip/extra/c.png');
  await expect(report).toContainText('Nằm trong thư mục con của gói');
  await page.screenshot({ path: 'test-results/screens/M-import-report-1280.png' });
  await page.keyboard.press('Escape');
  await expect(report).toBeHidden();
  // The report stays reachable from the card after the toast is gone.
  await card2.getByRole('button', { name: 'Bỏ qua 2 tệp — xem lý do' }).click();
  await expect(report.getByRole('listitem')).toHaveCount(2);
  await page.keyboard.press('Escape');

  // A damaged zip is rejected as a whole.
  await card2.locator('input[type=file]').setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('nope') });
  await expect(page.getByText('Đã thêm 0, bỏ qua 1.')).toBeVisible();
  await expect(card2.getByText('5 mẫu')).toBeVisible();
});
