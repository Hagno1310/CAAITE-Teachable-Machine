import { expect, test, type Page } from '@playwright/test';
import * as tf from '@tensorflow/tfjs';
import { strFromU8, unzipSync, zipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { shot } from './helpers';

// #14: Audio project end to end, on Chromium's fake microphone (a steady beep; launch flags in playwright.config).
const FRAMES = 43, BINS = 232;

async function record(card: ReturnType<Page['getByRole']>, times: number) {
  for (let i = 0; i < times; i++) {
    await card.getByRole('button', { name: 'Ghi 5 giây' }).click();
    await card.getByRole('button', { name: 'Tách thành 5 mẫu' }).click({ timeout: 20_000 });
  }
}

async function audioProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án âm thanh/ }).click();
  const bg = page.getByRole('region', { name: 'Tiếng ồn nền' });
  const clap = page.getByRole('region', { name: 'Lớp 2' });
  await expect(bg.getByRole('button', { name: 'Micro' })).toBeEnabled({ timeout: 60_000 });
  return { bg, clap, train: page.getByRole('region', { name: 'Huấn luyện' }) };
}

test.describe.configure({ mode: 'serial' });

test('Audio: background noise first and fixed, record 5 s → 5 samples, interruption keeps whole seconds, 20 s gate', async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker; });
  const { bg, clap, train } = await audioProject(page);

  // FR-PRJ-002 / FR-CLS-009: background noise is first, can be renamed but neither disabled nor deleted.
  await expect(page.locator('[data-flow=class]').first()).toHaveAttribute('aria-label', 'Tiếng ồn nền');
  await bg.getByRole('button', { name: 'Tuỳ chọn lớp: Tiếng ồn nền' }).click();
  await expect(page.getByRole('menuitem', { name: 'Xoá lớp' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: 'Tạm tắt lớp' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // FR-SMP-011: 5 seconds with a live spectrogram, split into 5 one-second samples.
  await bg.getByRole('button', { name: 'Micro' }).click();
  await expect(bg.getByTestId('spectrogram')).toBeVisible();
  await bg.getByRole('button', { name: 'Ghi 5 giây' }).click();
  await expect(bg.getByRole('button', { name: /Đang ghi/ })).toBeVisible();
  await page.screenshot({ path: shot('S1-audio-recording-1440.png') });
  await bg.getByRole('button', { name: 'Tách thành 5 mẫu' }).click({ timeout: 20_000 });
  await expect(bg.getByText('5 giây')).toBeVisible();
  // FR-TRN-011: Train says how far the background noise is.
  await expect(train.getByText('Cần ghi thêm tiếng ồn nền: 5/20 giây.')).toBeVisible();
  await record(bg, 3);
  await expect(bg.getByText('20 giây')).toBeVisible();
  await bg.getByRole('button', { name: 'Đóng micro' }).click();

  // FR-SMP-012: stopping after ~2.5 s keeps the 2 full seconds only.
  await clap.getByRole('button', { name: 'Micro' }).click();
  await clap.getByRole('button', { name: 'Ghi 5 giây' }).click();
  await expect(clap.getByRole('button', { name: /Đang ghi… 2\/5 giây/ })).toBeVisible({ timeout: 10_000 });
  await clap.getByRole('button', { name: /Đang ghi.*Dừng/ }).click();
  const kept = Number((await clap.getByText(/Đã dừng giữa chừng: chỉ giữ \d giây đã ghi đủ\./).textContent())!.match(/\d/)![0]);
  expect([2, 3]).toContain(kept); // the part-second at the stop is dropped
  await clap.getByRole('button', { name: `Tách thành ${kept} mẫu` }).click();
  await expect(clap.getByText(`${kept} mẫu`)).toBeVisible();
  await expect(train.getByText(`Lớp “Lớp 2” cần ít nhất 8 mẫu (${kept}/8).`)).toBeVisible();
  await record(clap, 2);
  await expect(clap.getByText(`${kept + 10} mẫu`)).toBeVisible();
  await expect(train.getByRole('button', { name: 'Huấn luyện mô hình' })).toBeEnabled();
});

test('Audio: train, preview by microphone, .tmc keeps spectrograms, packs, and the export runs in speech-commands', async ({ page, context }, info) => {
  test.skip(info.project.name === 'light', 'theme-independent: training, storage and compatibility (the recording screen is covered above)');
  test.setTimeout(600_000);
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker; });
  const { bg, clap, train } = await audioProject(page);
  await bg.getByRole('button', { name: 'Micro' }).click();
  await record(bg, 4);
  await bg.getByRole('button', { name: 'Đóng micro' }).click();
  await clap.getByRole('button', { name: 'Micro' }).click();
  await record(clap, 2);
  await clap.getByRole('button', { name: 'Đóng micro' }).click();
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 120_000 });

  // FR-PRV-002: live microphone preview — bars for every class.
  const preview = page.getByRole('region', { name: 'Chạy thử' });
  await expect(preview.getByTestId('spectrogram')).toBeVisible();
  await expect(preview.getByTestId('confidence')).toHaveCount(2, { timeout: 30_000 });
  await page.screenshot({ path: shot('S1-audio-preview-1440.png') });
  // The live preview runs the model twice a second; on the CI's software GPU that starves everything else.
  await preview.getByRole('button', { name: 'Tắt micro' }).click();

  // .tmc: spectrograms as samples/<class>/<id>.bin, background flag on the first class.
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const tmc = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  const manifest = JSON.parse(strFromU8(tmc['manifest.json']));
  expect(manifest.classes[0].background).toBe(true);
  const bins = manifest.classes.flatMap((c: { id: string; samples: string[] }) => c.samples.map((s) => tmc[`samples/${c.id}/${s}.bin`]));
  expect(bins).toHaveLength(30);
  bins.forEach((b: Uint8Array) => expect(b.byteLength).toBe(FRAMES * BINS * 4));

  // FR-SMP-013: the class's own pack is taken back; an image pack is refused.
  await clap.getByRole('button', { name: 'Tuỳ chọn lớp: Lớp 2' }).click();
  const [pack] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', { name: 'Tải gói mẫu (.zip)' }).click()]);
  const packBytes = readFileSync((await pack.path())!);
  await clap.locator('input[type=file]').setInputFiles([
    { name: 'lop2.zip', mimeType: 'application/zip', buffer: packBytes },
    { name: 'images.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'a.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) })) },
  ]);
  await expect(clap.getByText('20 mẫu')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Đã thêm 10, bỏ qua 1.')).toBeVisible();

  // Export → the official speech-commands 0.4.0 (tfjs 1.3.1) loads it.
  await page.getByRole('button', { name: 'Xuất mô hình' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Xuất mô hình' });
  const [zip] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: /Tải gói mô hình|Vẫn tải mô hình cũ/ }).click()]);
  expect(zip.suggestedFilename()).toBe('tm-my-audio-model.zip');
  const files = unzipSync(new Uint8Array(readFileSync((await zip.path())!)));
  expect(JSON.parse(strFromU8(files['metadata.json']))).toMatchObject({ wordLabels: ['Tiếng ồn nền', 'Lớp 2'] });
  await page.screenshot({ path: shot('M3-audio-1280.png') });

  // Probes: real recorded spectrograms (from the .tmc). The library's listen() normalizes, then predicts.
  const probes = [bins[0], bins[25], bins[29]].map((b: Uint8Array) => Array.from(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))));
  const lib = (p: string) => readFileSync(new URL(`../compat/node_modules/${p}`, import.meta.url));
  const tm = await context.newPage();
  const served: Record<string, [Buffer | Uint8Array, string]> = {
    'index.html': [Buffer.from('<!doctype html><script src="tf.min.js"></script><script src="sc.min.js"></script>'), 'text/html'],
    'tf.min.js': [lib('@tensorflow/tfjs/dist/tf.min.js'), 'text/javascript'],
    'sc.min.js': [lib('@tensorflow-models/speech-commands/dist/speech-commands.min.js'), 'text/javascript'],
    'model.json': [files['model.json'], 'application/json'],
    'metadata.json': [files['metadata.json'], 'application/json'],
    'weights.bin': [files['weights.bin'], 'application/octet-stream'],
  };
  await tm.route('http://tm-compat.test/**', (route) => {
    const [body, contentType] = served[new URL(route.request().url()).pathname.slice(1)] ?? [Buffer.from(''), 'text/plain'];
    return route.fulfill({ body: Buffer.from(body), contentType });
  });
  await tm.goto('http://tm-compat.test/index.html');
  const libOut = await tm.evaluate(async (probes) => {
    type R = { ensureModelLoaded(): Promise<void>; wordLabels(): string[]; recognize(x: unknown): Promise<{ scores: Float32Array }> };
    const w = window as unknown as { tf: { version: { tfjs: string }; tensor4d(d: number[], s: number[]): { sub(x: unknown): { div(x: unknown): unknown } }; moments(x: unknown): { mean: unknown; variance: { sqrt(): { add(n: number): unknown } } }; backend(): { epsilon(): number } }; speechCommands: { create(t: string, v: undefined, m: string, x: string): R } };
    const r = w.speechCommands.create('BROWSER_FFT', undefined, 'http://tm-compat.test/model.json', 'http://tm-compat.test/metadata.json');
    await r.ensureModelLoaded();
    const out: number[][] = [];
    for (const p of probes) {
      const x = w.tf.tensor4d(p, [1, 43, 232, 1]);
      const { mean, variance } = w.tf.moments(x);
      const n = x.sub(mean).div(variance.sqrt().add(w.tf.backend().epsilon()));
      out.push(Array.from((await r.recognize(n)).scores));
    }
    return { version: w.tf.version.tfjs, labels: r.wordLabels(), out };
  }, probes);
  expect(libOut.version).toBe('1.3.1');
  expect(libOut.labels).toEqual(['Tiếng ồn nền', 'Lớp 2']);

  // The same package on today's TF.js (the app's runtime; unit tests show it equals the app's own pipeline).
  await tf.setBackend('cpu');
  const json = JSON.parse(strFromU8(files['model.json']));
  const w = files['weights.bin'];
  const model = await tf.loadLayersModel(tf.io.fromMemory({ modelTopology: json.modelTopology, weightSpecs: json.weightsManifest[0].weights, weightData: w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength) as ArrayBuffer }));
  probes.forEach((p, i) => {
    const ours = tf.tidy(() => {
      const x = tf.tensor4d(p, [1, FRAMES, BINS, 1]);
      const { mean, variance } = tf.moments(x);
      return Array.from((model.predict(x.sub(mean).div(variance.sqrt().add(tf.backend().epsilon()))) as tf.Tensor).dataSync());
    });
    ours.forEach((v, k) => expect(Math.abs(v - libOut.out[i][k]), `probe ${i} class ${k}`).toBeLessThanOrEqual(0.01));
  });
});
