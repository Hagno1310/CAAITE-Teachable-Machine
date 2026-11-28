import { expect, test, type Page } from '@playwright/test';
import { pngs } from './helpers';

// Seam (3) of #9. A page reload drops all in-memory state the way a crash/kill does; IndexedDB survives both.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; });
});

async function dirtyImageProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await page.getByRole('button', { name: 'Thêm lớp' }).click();
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [200, 60, 60], 2, 'r'));
  await expect(card1.getByText('2 mẫu')).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(2600); // FR-REC-001: written within 2 s of the last change
}

const recovery = (page: Page) => page.getByRole('dialog', { name: 'Khôi phục dự án chưa lưu?' });

/** Reload, then wait until the app has looked for an autosave (so "no dialog" is a real answer). */
async function reloadAndCheck(page: Page) {
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.autosaveChecked === 'true');
}

test('after a crash the unsaved project is offered and fully recovered (FR-REC-001/002, NFR-REL-001)', async ({ page }) => {
  test.setTimeout(180_000);
  await dirtyImageProject(page);
  await page.reload();
  const dialog = recovery(page);
  await expect(dialog).toContainText('Tìm thấy “Dự án chưa đặt tên” chưa lưu từ');
  await expect(dialog).toContainText('3 lớp, 2 mẫu');
  await expect(dialog.getByRole('button', { name: 'Khôi phục' })).toBeFocused();
  await page.screenshot({ path: 'test-results/screens/M1-recover-1280.png' });
  await dialog.getByRole('button', { name: 'Khôi phục' }).click();
  await expect(page.getByRole('region', { name: 'Lớp 1' }).getByText('2 mẫu')).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('region', { name: 'Lớp 3' })).toBeVisible();
  await expect(page.locator('header').first()).toContainText('•'); // still unsaved
  await page.waitForTimeout(2600);
  const records = await page.evaluate(() => new Promise<number>((resolve) => {
    const req = indexedDB.open('ctm', 1);
    req.onsuccess = () => { const c = req.result.transaction('autosave').objectStore('autosave').count(); c.onsuccess = () => { resolve(c.result); req.result.close(); }; };
  }));
  expect(records, 'the recovered record is handed over, not duplicated').toBe(1);
});

test('skip asks once more, then the autosave is gone; leaving without saving also forgets it', async ({ page }) => {
  test.setTimeout(180_000);
  await dirtyImageProject(page);
  await page.reload();
  const dialog = recovery(page);
  await dialog.getByRole('button', { name: 'Bỏ qua' }).click();
  await expect(dialog).toContainText('Bản tự lưu sẽ bị xoá');
  await dialog.getByRole('button', { name: 'Quay lại' }).click();
  await expect(dialog.getByRole('button', { name: 'Khôi phục' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Bỏ qua' }).click();
  await dialog.getByRole('button', { name: 'Xoá bản tự lưu' }).click();
  await expect(dialog).toHaveCount(0);
  await reloadAndCheck(page);
  await expect(page.getByRole('button', { name: 'Mở dự án (.tmc)' })).toBeVisible();
  await expect(recovery(page)).toHaveCount(0);

  // A decided exit ("Don't save") also removes it.
  await dirtyImageProject(page);
  await page.getByRole('button', { name: 'Về màn hình bắt đầu' }).click();
  await page.getByRole('dialog', { name: /Lưu thay đổi/ }).getByRole('button', { name: 'Không lưu' }).click();
  await expect(page.getByRole('button', { name: 'Mở dự án (.tmc)' })).toBeVisible(); // the app leaves after deleting
  await reloadAndCheck(page);
  await expect(page.getByRole('button', { name: 'Mở dự án (.tmc)' })).toBeVisible();
  await expect(recovery(page)).toHaveCount(0);
});

test('an unreadable autosave is offered as a raw file, then cleared (FR-REC-003)', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => new Promise<void>((resolve, reject) => {
    const req = indexedDB.open('ctm', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('autosave');
    req.onsuccess = () => {
      const t = req.result.transaction('autosave', 'readwrite');
      t.objectStore('autosave').put({ savedAt: Date.now(), name: 'Cũ', classes: 2, samples: 9, bytes: new Uint8Array([1, 2, 3]) }, 'current');
      t.oncomplete = () => { req.result.close(); resolve(); };
      t.onerror = () => reject(t.error);
    };
  }));
  await page.reload();
  const dialog = recovery(page);
  await expect(dialog).toContainText('Không đọc được bản tự lưu');
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Lưu ra tệp' }).click()]);
  expect(download.suggestedFilename()).toBe('Cu.tmc');
  await expect(dialog).toHaveCount(0);
  // A plain download can't be confirmed (it may go nowhere on Android), so the record is kept and offered again;
  // only an explicit delete removes it.
  await page.reload();
  await expect(recovery(page)).toContainText('Không đọc được bản tự lưu');
  await recovery(page).getByRole('button', { name: 'Xoá bản tự lưu' }).click();
  await expect(recovery(page)).toHaveCount(0); // the dialog closes after deleting
  await reloadAndCheck(page);
  await expect(page.getByRole('button', { name: 'Mở dự án (.tmc)' })).toBeVisible();
  await expect(recovery(page)).toHaveCount(0);
});
