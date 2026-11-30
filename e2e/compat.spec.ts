import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { pngs, expectNoHScroll, shot } from './helpers';

// Seam (2) of #7 / FR-EXP-002: the exported package must load in the OFFICIAL @teachablemachine/image library
// (0.8.5 on tfjs 1.3.1, installed in compat/) and predict what the app predicts.
const lib = (p: string) => readFileSync(new URL(`../compat/node_modules/${p}`, import.meta.url));

test('the exported TF.js package runs in @teachablemachine/image and agrees with the app', async ({ page, context }) => {
  test.setTimeout(240_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 60_000 });
  await card1.locator('input[type=file]').setInputFiles(await pngs(page, [220, 40, 40], 6, 'red'));
  await expect(card1.getByText('6 mẫu')).toBeVisible({ timeout: 60_000 });
  await card2.locator('input[type=file]').setInputFiles(await pngs(page, [40, 60, 220], 6, 'blue'));
  await expect(card2.getByText('6 mẫu')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(page.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 90_000 });

  // App predictions for square probes (no resampling differences between app and library).
  const probes = [
    ...(await pngs(page, [200, 60, 60], 1, 'reddish', [224, 224])),
    ...(await pngs(page, [60, 70, 200], 1, 'bluish', [224, 224])),
    ...(await pngs(page, [130, 50, 130], 1, 'purple', [224, 224])),
  ];
  const preview = page.getByRole('region', { name: 'Chạy thử' });
  await preview.getByRole('radio', { name: 'Tệp ảnh' }).click();
  const appPct: number[][] = [];
  let previous: string | null = null;
  for (const probe of probes) {
    await preview.locator('input[type=file]').setInputFiles(probe);
    await expect.poll(() => preview.locator('img').getAttribute('src'), { timeout: 30_000 }).not.toBe(previous); // image and bars update together
    previous = await preview.locator('img').getAttribute('src');
    appPct.push((await preview.getByTestId('confidence').locator(':scope > span:last-child').allTextContents()).map((s) => Number(s.replace('%', ''))));
  }

  // Export: dialog, snippet copy (with its Apache-2.0 attribution), zip download.
  await preview.getByRole('button', { name: 'Xuất mô hình' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xuất mô hình' });
  await dialog.getByRole('button', { name: 'Sao chép' }).click();
  await expect(dialog.getByRole('button', { name: /Đã chép/ })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain('tmImage.load(URL + "model.json"');
  expect(copied.split('\n')[0]).toMatch(/teachablemachine-community \(Apache-2\.0\)/); // attribution travels with the code
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Tải gói mô hình (.zip)' }).click()]);
  expect(download.suggestedFilename()).toBe('tm-my-image-model.zip');
  const files = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  expect(Object.keys(files).sort()).toEqual(['metadata.json', 'model.json', 'weights.bin']);
  expect(JSON.parse(new TextDecoder().decode(files['metadata.json'])).labels).toEqual(['Lớp 1', 'Lớp 2']);

  // A separate page with only tfjs 1.3.1 + the official library, served from memory.
  const tm = await context.newPage();
  const served: Record<string, [Buffer | Uint8Array, string]> = {
    'index.html': [Buffer.from('<!doctype html><script src="tf.min.js"></script><script src="tm.min.js"></script>'), 'text/html'],
    'tf.min.js': [lib('@tensorflow/tfjs/dist/tf.min.js'), 'text/javascript'],
    'tm.min.js': [lib('@teachablemachine/image/dist/teachablemachine-image.min.js'), 'text/javascript'],
    'model.json': [files['model.json'], 'application/json'],
    'metadata.json': [files['metadata.json'], 'application/json'],
    'weights.bin': [files['weights.bin'], 'application/octet-stream'],
  };
  await tm.route('http://tm-compat.test/**', (route) => {
    const [body, contentType] = served[new URL(route.request().url()).pathname.slice(1)] ?? [Buffer.from(''), 'text/plain'];
    return route.fulfill({ body: Buffer.from(body), contentType });
  });
  await tm.goto('http://tm-compat.test/index.html');
  const libPct = await tm.evaluate(async (b64s) => {
    const w = window as unknown as { tf: { version: { tfjs: string } }; tmImage: { load(m: string, x: string): Promise<{ predict(i: HTMLImageElement): Promise<{ probability: number }[]> }> } };
    const model = await w.tmImage.load('model.json', 'metadata.json');
    const out: number[][] = [];
    for (const b64 of b64s) {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      out.push((await model.predict(img)).map((p) => Math.round(p.probability * 100)));
    }
    return { version: w.tf.version.tfjs, out };
  }, probes.map((p) => p.buffer.toString('base64')));

  expect(libPct.version).toBe('1.3.1');
  libPct.out.forEach((lib, i) => {
    const app = appPct[i];
    expect(lib.indexOf(Math.max(...lib)), `probe ${probes[i].name}: same top class`).toBe(app.indexOf(Math.max(...app)));
    lib.forEach((v, k) => expect(Math.abs(v - app[k]), `probe ${probes[i].name} class ${k}: app ${app[k]}% vs library ${v}%`).toBeLessThanOrEqual(1));
  });

  await dialog.page().bringToFront();
  await page.screenshot({ path: shot('M3-1280.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHScroll(page, 'no horizontal scroll @390');
  await page.screenshot({ path: shot('M3-390.png') });
});
