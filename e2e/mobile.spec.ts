import { expect, test, type Page } from '@playwright/test';
import { expectNoHScroll, pngs } from './helpers';

// Seams (2)–(4) of #12: the phone and tablet layouts, and Android behaviour (UA spoofed: the app keys
// Android-only behaviour off the user agent, so Chromium can stand in for the WebView).

const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; 23113RKC6G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

async function openImageProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  await expect(page.getByRole('region', { name: 'Lớp 1' }).getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
}

async function addTwoClasses(page: Page, n = 6) {
  const card = (name: string) => page.getByRole('region', { name });
  await card('Lớp 1').locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], n, 'r'));
  await expect(card('Lớp 1').getByText(`${n} mẫu`)).toBeVisible({ timeout: 90_000 });
  await card('Lớp 2').locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], n, 'b'));
  await expect(card('Lớp 2').getByText(`${n} mẫu`)).toBeVisible({ timeout: 90_000 });
}

/** NFR-A11Y-003: every visible control on screen is at least 44×44 px. */
async function expectTouchTargets(page: Page, label: string) {
  const small = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button, select, summary, a[href], [role=radio], input:not([type=checkbox]):not([type=file]):not([type=hidden])')]
      .filter((e) => e.checkVisibility() && !e.closest('[inert]'))
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width > 0 && (r.width < 43.5 || r.height < 43.5))
      .map(({ e, r }) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}×${Math.round(r.height)}`));
  expect(small, `touch targets < 44px ${label}`).toEqual([]);
}

test.describe('phone (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a stepper leads ① Samples → ② Training → ③ Preview; ③ stays locked until there is a model', async ({ page }) => {
    test.setTimeout(240_000);
    await openImageProject(page);
    const steps = page.getByRole('navigation', { name: 'Các bước' });
    const step = (n: RegExp) => steps.getByRole('button', { name: n });
    await expect(step(/Thu mẫu/)).toHaveAttribute('aria-current', 'step');
    await expect(step(/Chạy thử/)).toBeDisabled();
    // One step at a time.
    await expect(page.getByRole('region', { name: 'Huấn luyện' })).toBeHidden();
    await expect(page.getByRole('region', { name: 'Chạy thử' })).toBeHidden();
    await expectTouchTargets(page, '① empty');

    await addTwoClasses(page);
    await page.screenshot({ path: 'test-results/screens/stepper-1-390.png' });
    await page.getByRole('button', { name: 'Tiếp: Huấn luyện' }).click();
    const train = page.getByRole('region', { name: 'Huấn luyện' });
    await expect(train).toBeVisible();
    await expect(page.getByRole('region', { name: 'Lớp 1' })).toBeHidden();
    await expect(step(/Thu mẫu/)).toContainText('✓'); // ready to train
    await expectTouchTargets(page, '②');

    await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
    await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });
    await expect(step(/Chạy thử/)).toBeEnabled();
    await page.screenshot({ path: 'test-results/screens/stepper-2-390.png' });
    await page.getByRole('button', { name: 'Tiếp: Chạy thử' }).click();

    const preview = page.getByRole('region', { name: 'Chạy thử' });
    await expect(preview).toBeVisible();
    await expect(step(/Chạy thử/)).toHaveAttribute('aria-current', 'step');
    // The export action stays in reach at the bottom of the screen (UI-SPEC §4.7).
    const exp = preview.getByRole('button', { name: 'Xuất mô hình' });
    await exp.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))); // the step slides in
    const box = (await exp.boundingBox())!;
    expect(box.y + box.height).toBeGreaterThan(844 - 100);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await expect(preview.getByTestId('confidence')).toHaveCount(2, { timeout: 30_000 });
    // Scrolled to the end, nothing hides under the pinned button.
    await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight }));
    const last = (await preview.getByTestId('confidence').last().boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual((await exp.boundingBox())!.y);
    await expectTouchTargets(page, '③');
    await expectNoHScroll(page, '③');
    await page.screenshot({ path: 'test-results/screens/stepper-3-390.png' });

    // The bar navigates back; the capture frame opens as a 90% bottom sheet.
    await step(/Thu mẫu/).click();
    await page.getByRole('region', { name: 'Lớp 1' }).getByRole('button', { name: 'Webcam' }).click();
    const sheet = page.getByRole('dialog', { name: 'Lớp 1' });
    await expect(sheet.getByRole('button', { name: 'Giữ để ghi' })).toBeVisible({ timeout: 15_000 });
    await sheet.evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished)));
    const s = (await sheet.boundingBox())!;
    expect(Math.abs(s.height - 844 * 0.9)).toBeLessThan(2);
    expect(Math.abs(s.y + s.height - 844)).toBeLessThan(1);
    await expectTouchTargets(page, 'sheet');
    await page.screenshot({ path: 'test-results/screens/capture-sheet-390.png' });
    await sheet.getByRole('button', { name: 'Đóng webcam' }).click();
    await expect(sheet).toBeHidden();
  });
});

test.describe('tablet (900 px)', () => {
  test.use({ viewport: { width: 900, height: 1000 } });

  test('two columns: classes on the left, Training above Preview on the right; no stepper', async ({ page }) => {
    await openImageProject(page);
    await expect(page.getByRole('navigation', { name: 'Các bước' })).toBeHidden();
    const [cls, train, preview] = await Promise.all(['Lớp 1', 'Huấn luyện', 'Chạy thử'].map((n) => page.getByRole('region', { name: n }).boundingBox()));
    expect(train!.x).toBeGreaterThan(cls!.x + cls!.width);
    expect(Math.abs(preview!.x - train!.x)).toBeLessThan(1);
    expect(preview!.y).toBeGreaterThan(train!.y + train!.height);
    expect(train!.y - cls!.y).toBeLessThan(40); // both columns start at the top
    await expectNoHScroll(page, '@900');
    await page.screenshot({ path: 'test-results/screens/workspace-900.png' });
  });
});

test.describe('Android', () => {
  test.use({ viewport: { width: 390, height: 844 }, userAgent: ANDROID_UA, isMobile: true, hasTouch: true });

  const setVisibility = (page: Page, state: 'hidden' | 'visible') => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  }, state);

  test('going to the background cancels training and says so on return (FR-TRN-009)', async ({ page }) => {
    test.setTimeout(240_000);
    await openImageProject(page);
    await addTwoClasses(page);
    await page.getByRole('button', { name: 'Tiếp: Huấn luyện' }).click();
    const train = page.getByRole('region', { name: 'Huấn luyện' });
    await train.getByRole('button', { name: 'Thiết lập' }).click();
    await train.getByRole('spinbutton', { name: /^Epochs/ }).fill('1000');
    await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
    await expect(train.getByText(/Epoch \d+/)).toBeVisible({ timeout: 60_000 });

    await setVisibility(page, 'hidden');
    await expect(train.getByRole('button', { name: 'Huấn luyện mô hình' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Huấn luyện đã bị huỷ vì ứng dụng chạy nền')).toHaveCount(0); // told on return, not while away
    await setVisibility(page, 'visible');
    await expect(page.getByText('Huấn luyện đã bị huỷ vì ứng dụng chạy nền.')).toBeVisible();
  });

  test('rotating stops recording, keeps the samples and re-lays out (FR-DEV-004)', async ({ page }) => {
    test.setTimeout(180_000);
    await openImageProject(page);
    const card = page.getByRole('region', { name: 'Lớp 1' });
    await card.getByRole('button', { name: 'Webcam' }).click();
    const sheet = page.getByRole('dialog', { name: 'Lớp 1' });
    const hold = sheet.getByRole('button', { name: 'Giữ để ghi' });
    await expect(hold).toBeVisible({ timeout: 15_000 });
    const count = async () => Number((await card.locator('header span').last().textContent())!.replace(/\D/g, ''));
    await hold.hover();
    await page.mouse.down();
    await expect.poll(count, { timeout: 60_000 }).toBeGreaterThan(1);

    await page.evaluate(() => screen.orientation.dispatchEvent(new Event('change')));
    await expect(sheet.getByRole('button', { name: 'Giữ để ghi' })).toHaveAttribute('aria-pressed', 'false'); // stopped although still held
    await expect(page.getByText('Đã dừng ghi vì xoay màn hình')).toBeVisible();
    await page.waitForTimeout(1500); // a frame already being embedded may still land (slow on SwiftShader)
    const kept = await count();
    await page.waitForTimeout(1500);
    expect(await count(), 'no recording after rotation').toBe(kept);
    await page.mouse.up();

    await page.setViewportSize({ width: 844, height: 390 }); // landscape: two columns
    await expect(page.getByRole('navigation', { name: 'Các bước' })).toBeHidden();
    expect(await count()).toBe(kept);
    await expectNoHScroll(page, 'landscape');
  });
});

