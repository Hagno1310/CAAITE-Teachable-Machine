import { expect, test, type Page } from '@playwright/test';
import { pngs } from './helpers';

// Seam (4) of #6: training controls in the real UI.

async function imageProjectWithSamples(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 4, 'r'));
  await expect(card1.getByText('4 mẫu')).toBeVisible({ timeout: 90_000 });
  await card2.locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 4, 'b'));
  await expect(card2.getByText('4 mẫu')).toBeVisible({ timeout: 90_000 });
  return { card1, card2 };
}

test('settings, stop keeps the previous model, and the stale banner', async ({ page }) => {
  test.setTimeout(240_000);
  const { card1 } = await imageProjectWithSamples(page);
  const train = page.getByRole('region', { name: 'Huấn luyện' });
  await train.getByRole('button', { name: 'Thiết lập' }).click();
  const epochs = train.getByRole('spinbutton', { name: /^Epochs/ });
  await expect(epochs).toHaveValue('50');

  // 8 training samples < batch 16 → the panel says the batch shrinks (FR-TRN-004).
  await expect(train.getByText('Chỉ có 8 mẫu huấn luyện nên batch size sẽ là 8.')).toBeVisible();

  // Invalid value blocks training; Reset restores the defaults (FR-TRN-002).
  await epochs.fill('0');
  await expect(train.getByRole('button', { name: 'Huấn luyện mô hình' })).toBeDisabled();
  await expect(train.getByText('Giá trị chưa hợp lệ.').first()).toBeVisible();
  await train.getByRole('button', { name: 'Khôi phục mặc định' }).click();
  await expect(epochs).toHaveValue('50');

  // A short run gives a first model.
  await epochs.fill('3');
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });
  const exportBtn = page.getByRole('region', { name: 'Chạy thử' }).getByRole('button', { name: 'Xuất mô hình' });
  await expect(exportBtn).toBeVisible();

  // A long run is stopped mid-way: the previous model stays usable (FR-TRN-006), settings were locked meanwhile.
  await epochs.fill('1000');
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText(/Epoch \d+\/1000/)).toBeVisible({ timeout: 30_000 });
  await expect(epochs).toBeDisabled();
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeDisabled(); // FR-TRN-007
  await train.getByRole('button', { name: 'Dừng' }).click();
  await expect(train.getByText('Đã dừng. Mô hình trước đó (nếu có) vẫn được giữ.')).toBeVisible({ timeout: 30_000 });
  await expect(exportBtn).toBeVisible();

  // New data after training → stale banner and "Train again" (FR-TRN-013).
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 1, 'r2'));
  await expect(card1.getByText('5 mẫu')).toBeVisible({ timeout: 60_000 });
  await expect(train.getByText('Dữ liệu đã thay đổi sau lần huấn luyện cuối.')).toBeVisible();
  await expect(train.getByRole('button', { name: 'Huấn luyện lại' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/S1-train-stale-1440.png' });
});

test('without WebGL2 the app says so once and trains on WASM (FR-DEV-003)', async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as unknown as { getContext: (kind: string, ...rest: unknown[]) => unknown };
    const original = proto.getContext;
    proto.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === 'webgl2' ? null : original.call(this, kind, ...rest);
    };
  });
  await imageProjectWithSamples(page);
  await expect(page.getByText('Máy này không hỗ trợ WebGL2 nên ứng dụng chạy bằng WASM; huấn luyện sẽ chậm hơn.')).toBeVisible();
  const train = page.getByRole('region', { name: 'Huấn luyện' });
  await train.getByRole('button', { name: 'Thiết lập' }).click();
  await train.getByRole('spinbutton', { name: /^Epochs/ }).fill('5');
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 120_000 });
});
