import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { pngs } from './helpers';

// Seam (5) of #8. The File System Access pickers are native dialogs Playwright can't drive, so the tests take the
// fallback path every non-Chromium platform uses: download to save, file input to open.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker;
  });
});

async function saveWithCtrlS(page: Page, toast?: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  if (toast) await expect(page.getByText(toast)).toBeVisible(); // before reading the file: the toast times out
  return { name: download.suggestedFilename(), bytes: readFileSync((await download.path())!) };
}

async function openFromStart(page: Page, file: { name: string; bytes: Buffer }) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Mở dự án (.tmc)' }).click()]);
  await chooser.setFiles({ name: file.name, mimeType: 'application/octet-stream', buffer: file.bytes });
}

test('save with Ctrl+S, reopen from the start screen: classes, samples and model come back', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 3, 'r'));
  await card2.locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 3, 'b'));
  await expect(card2.getByText('3 mẫu')).toBeVisible({ timeout: 90_000 });
  await expect(card1.getByText('3 mẫu')).toBeVisible({ timeout: 90_000 });
  await card1.getByRole('button', { name: 'Lớp 1', exact: true }).click();
  await page.getByRole('textbox', { name: 'Tên lớp' }).fill('Mèo đỏ');
  await page.keyboard.press('Enter');
  const train = page.getByRole('region', { name: 'Huấn luyện' });
  await train.getByRole('button', { name: 'Thiết lập' }).click();
  await train.getByRole('spinbutton', { name: /^Epochs/ }).fill('4');
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });

  const title = page.locator('header').first();
  await expect(title).toContainText('Dự án chưa đặt tên •'); // unsaved marker
  await page.locator('body').click({ position: { x: 5, y: 300 } }); // focus out of inputs so Ctrl+S reaches the app
  const file = await saveWithCtrlS(page, 'Đã lưu “Dự án chưa đặt tên”.'); // a download keeps the user's name
  expect(file.name).toBe('Du an chua dat ten.tmc');
  await expect(title).not.toContainText('•');

  // Back to start (nothing unsaved → no question), then reopen.
  await page.getByRole('button', { name: 'Về màn hình bắt đầu' }).click();
  await openFromStart(page, file);
  await expect(page.getByRole('region', { name: 'Mèo đỏ' }).getByText('3 mẫu')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole('region', { name: 'Lớp 2' }).getByText('3 mẫu')).toBeVisible();
  await expect(title).toContainText('Du an chua dat ten');
  await expect(title).not.toContainText('•'); // just opened = saved
  await expect(page.getByRole('region', { name: 'Chạy thử' }).getByRole('button', { name: 'Xuất mô hình' })).toBeVisible(); // model restored
  await expect(train.getByText('Dữ liệu đã thay đổi sau lần huấn luyện cuối.')).toHaveCount(0); // and still current
  await expect(train.getByRole('spinbutton', { name: /^Epochs/ })).toHaveCount(0); // (settings collapsed)
  await train.getByRole('button', { name: 'Thiết lập' }).click();
  await expect(train.getByRole('spinbutton', { name: /^Epochs/ })).toHaveValue('4'); // settings restored
});

test('leaving with unsaved changes asks Save / Don’t save / Cancel; a damaged file leaves the project as it is', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  await page.getByRole('button', { name: 'Thêm lớp' }).click(); // an unsaved change
  const title = page.locator('header').first();
  await expect(title).toContainText('•');

  // Opening a damaged file from the project menu: error, current project untouched.
  await page.getByRole('button', { name: 'Dự án', exact: true }).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/S1-project-menu-1280.png' });
  await page.getByRole('menuitem', { name: /Mở dự án/ }).click();
  const unsaved = page.getByRole('dialog', { name: /Lưu thay đổi/ });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/screens/M2-unsaved-1280.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/screens/M2-unsaved-390.png' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(unsaved.getByRole('button', { name: 'Lưu', exact: true })).toBeFocused(); // Save is the default
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), unsaved.getByRole('button', { name: 'Không lưu' }).click()]);
  await chooser.setFiles({ name: 'broken.tmc', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') });
  await expect(page.getByText('Tệp này bị hỏng hoặc không phải dự án .tmc.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lớp 3' })).toBeVisible();
  await expect(title).toContainText('•');

  // Back: Cancel stays; Save saves, then leaves.
  await page.getByRole('button', { name: 'Về màn hình bắt đầu' }).click();
  await unsaved.getByRole('button', { name: 'Huỷ' }).click();
  await expect(page.getByRole('region', { name: 'Lớp 3' })).toBeVisible();
  await page.getByRole('button', { name: 'Về màn hình bắt đầu' }).click();
  const [download] = await Promise.all([page.waitForEvent('download'), unsaved.getByRole('button', { name: 'Lưu', exact: true }).click()]);
  expect(download.suggestedFilename()).toBe('Du an chua dat ten.tmc');
  await expect(page.getByRole('button', { name: 'Mở dự án (.tmc)' })).toBeVisible();

  // Opening a damaged file from the start screen says why.
  await openFromStart(page, { name: 'x.tmc', bytes: Buffer.from('PK nope') });
  await expect(page.getByRole('alert')).toHaveText('Tệp này bị hỏng hoặc không phải dự án .tmc.');
});

test('rename the project from the top bar: the saved file takes the new name, Esc cancels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const title = page.locator('header').first();
  await title.getByTitle('Đổi tên dự án').click();
  await page.getByRole('textbox', { name: 'Tên dự án' }).fill('Bài 1: Mèo');
  await page.keyboard.press('Enter');
  await expect(title).toContainText('Bài 1: Mèo •'); // a rename is an unsaved change
  await title.getByTitle('Đổi tên dự án').click();
  await page.getByRole('textbox', { name: 'Tên dự án' }).fill('bỏ');
  await page.keyboard.press('Escape');
  await expect(title).toContainText('Bài 1: Mèo');
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  expect((await saveWithCtrlS(page)).name).toBe('Bai 1 Meo.tmc');
  await expect(title).not.toContainText('•');
});
