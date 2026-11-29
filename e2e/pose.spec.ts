import { expect, test, type Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { readFileSync } from 'node:fs';
import { pngs, poseCrops, shot } from './helpers';

// #13: Pose project end to end. PoseNet needs real people, so samples are crops of two public-domain photos
// (e2e/fixtures/README.md): arms raised vs. standing at attention.
const UP = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const DOWN = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9];

async function trainedPoseProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Dự án tư thế/ }).click();
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  const card2 = page.getByRole('region', { name: 'Lớp 2' });
  await expect(card1.getByRole('button', { name: 'Tải ảnh lên' })).toBeEnabled({ timeout: 90_000 });
  // FR-SMP-010: a picture without a person is not added and is reported.
  await card1.locator('input[type=file]').setInputFiles([...(await poseCrops(page, 'pose-arms-up', UP, 'up')), ...(await pngs(page, [90, 120, 90], 1, 'grass', [224, 224]))]);
  await expect(card1.getByText(`${UP.length} mẫu`)).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText(`Đã thêm ${UP.length}, bỏ qua 1.`)).toBeVisible();
  await page.getByRole('button', { name: 'Chi tiết' }).click();
  await expect(page.getByRole('dialog').getByText('Không nhận diện được người trong ảnh')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).first().click();
  await card2.locator('input[type=file]').setInputFiles(await poseCrops(page, 'pose-arms-down', DOWN, 'down'));
  await expect(card2.getByText(`${DOWN.length} mẫu`)).toBeVisible({ timeout: 120_000 });

  const train = page.getByRole('region', { name: 'Huấn luyện' });
  await train.getByRole('button', { name: 'Thiết lập' }).click();
  await expect(train.getByRole('spinbutton', { name: /^Learning rate/ })).toHaveValue('0.0001'); // Pose default
  await train.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
  await expect(train.getByText('✓ Đã huấn luyện xong')).toBeVisible({ timeout: 120_000 });
}

/** Preview by file: returns the confidences (%) shown for each probe. */
async function previewFiles(page: Page, probes: { name: string; mimeType: string; buffer: Buffer }[]) {
  const preview = page.getByRole('region', { name: 'Chạy thử' });
  await preview.getByRole('radio', { name: 'Tệp ảnh' }).click();
  const out: number[][] = [];
  let previous: string | null = null;
  for (const probe of probes) {
    await preview.locator('input[type=file]').setInputFiles(probe);
    await expect.poll(() => preview.locator('img').getAttribute('src'), { timeout: 30_000 }).not.toBe(previous);
    previous = await preview.locator('img').getAttribute('src');
    out.push((await preview.getByTestId('confidence').locator(':scope > span:last-child').allTextContents()).map((s) => Number(s.replace('%', ''))));
  }
  return out;
}

test('Pose: samples need a person, skeleton in capture and preview, keypoints survive save and open', async ({ page }) => {
  test.setTimeout(300_000);
  // Native file pickers can't be driven: save takes the download path, as on every non-Chromium platform.
  await page.addInitScript(() => { delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker; delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker; });
  await trainedPoseProject(page);

  // Preview by file: the right class, with the skeleton drawn over the picture (FR-PRV-005).
  const preview = page.getByRole('region', { name: 'Chạy thử' });
  const [up, down] = await previewFiles(page, [...(await poseCrops(page, 'pose-arms-up', [0.5], 'probe-up')), ...(await poseCrops(page, 'pose-arms-down', [0.5], 'probe-down'))]);
  expect(up[0]).toBeGreaterThan(up[1]);
  expect(down[1]).toBeGreaterThan(down[0]);
  await expect(preview.getByTestId('keypoints')).toBeVisible();
  await expect(preview.getByTestId('keypoints').locator('line')).not.toHaveCount(0);

  // Webcam capture: the fake camera shows no person, so recording adds nothing and says why (FR-SMP-010).
  const card1 = page.getByRole('region', { name: 'Lớp 1' });
  await card1.getByRole('button', { name: 'Webcam' }).click();
  await expect(card1.getByRole('status').filter({ hasText: 'Không nhận diện được người' })).toBeVisible({ timeout: 30_000 });
  const hold = card1.getByRole('button', { name: 'Giữ để ghi' });
  await hold.hover();
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();
  await expect(card1.getByText(`${UP.length} mẫu`)).toBeVisible();
  await page.screenshot({ path: shot('S1-pose-1440.png') });
  await card1.getByRole('button', { name: 'Đóng webcam' }).first().click();

  // .tmc keeps every sample with its keypoints; reopening restores them (and the model).
  await page.locator('body').click({ position: { x: 5, y: 300 } });
  const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')]);
  const bytes = readFileSync((await download.path())!);
  const zip = unzipSync(new Uint8Array(bytes));
  const manifest = JSON.parse(strFromU8(zip['manifest.json']));
  expect(manifest.projectType).toBe('pose');
  for (const c of manifest.classes) for (const sid of c.samples) {
    expect(JSON.parse(strFromU8(zip[`samples/${c.id}/${sid}.json`])), `keypoints of ${sid}`).toHaveLength(17 * 3); // ADR-0004
  }
  await page.getByRole('button', { name: 'Về màn hình bắt đầu' }).click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Mở dự án (.tmc)' }).click()]);
  await chooser.setFiles({ name: 'pose.tmc', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.getByRole('region', { name: 'Lớp 1' }).getByText(`${UP.length} mẫu`)).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole('region', { name: 'Lớp 2' }).getByText(`${DOWN.length} mẫu`)).toBeVisible();
  const [again] = await previewFiles(page, await poseCrops(page, 'pose-arms-up', [0.5], 'probe-again'));
  expect(again[0]).toBeGreaterThan(again[1]);
});

// FR-EXP-002 for Pose: the package runs in the OFFICIAL @teachablemachine/pose (0.8.6 on tfjs 1.3.1, compat/) and
// agrees with the app. PoseNet weights are served from the app's bundled copy instead of Google's CDN.
const lib = (p: string) => readFileSync(new URL(`../compat/node_modules/${p}`, import.meta.url));
const posenetDir = new URL('../public/models/posenet_mobilenet_075_stride16/', import.meta.url);

test('the exported Pose package runs in @teachablemachine/pose and agrees with the app', async ({ page, context }, info) => {
  test.skip(info.project.name === 'light', 'model compatibility does not depend on the theme; the M3 screen is covered in compat.spec');
  test.setTimeout(300_000);
  await trainedPoseProject(page);
  const probes = [
    ...(await poseCrops(page, 'pose-arms-up', [0.1, 0.85], 'probe-up')),
    ...(await poseCrops(page, 'pose-arms-down', [0.2, 0.8], 'probe-down')),
  ];
  const appPct = await previewFiles(page, probes);

  const preview = page.getByRole('region', { name: 'Chạy thử' });
  await preview.getByRole('button', { name: 'Xuất mô hình' }).click();
  const dialog = page.getByRole('dialog', { name: 'Xuất mô hình' });
  await expect(dialog.getByText(/thư viện @teachablemachine\/pose/)).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: 'Tải gói mô hình (.zip)' }).click()]);
  expect(download.suggestedFilename()).toBe('tm-my-pose-model.zip');
  const files = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  expect(JSON.parse(strFromU8(files['metadata.json']))).toMatchObject({ packageName: '@teachablemachine/pose', labels: ['Lớp 1', 'Lớp 2'] });
  await page.screenshot({ path: shot('M3-pose-1280.png') });

  const tm = await context.newPage();
  const served: Record<string, [Buffer | Uint8Array, string]> = {
    'index.html': [Buffer.from('<!doctype html><script src="tf.min.js"></script><script src="tm.min.js"></script>'), 'text/html'],
    'tf.min.js': [lib('@tensorflow/tfjs/dist/tf.min.js'), 'text/javascript'],
    'tm.min.js': [lib('@teachablemachine/pose/dist/teachablemachine-pose.min.js'), 'text/javascript'],
    'model.json': [files['model.json'], 'application/json'],
    'metadata.json': [files['metadata.json'], 'application/json'],
    'weights.bin': [files['weights.bin'], 'application/octet-stream'],
  };
  await tm.route('http://tm-compat.test/**', (route) => {
    const [body, contentType] = served[new URL(route.request().url()).pathname.slice(1)] ?? [Buffer.from(''), 'text/plain'];
    return route.fulfill({ body: Buffer.from(body), contentType });
  });
  // The library's posenet.load() fetches model-stride16.json + shards from Google: answer from public/models.
  await tm.route('https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/float/075/**', (route) => {
    const file = new URL(route.request().url()).pathname.split('/').pop()!;
    return route.fulfill({ body: readFileSync(new URL(file === 'model-stride16.json' ? 'model.json' : file, posenetDir)) });
  });
  await tm.goto('http://tm-compat.test/index.html');
  const libPct = await tm.evaluate(async (b64s) => {
    type Pred = { probability: number };
    const w = window as unknown as { tf: { version: { tfjs: string } }; tmPose: { load(m: string, x: string): Promise<{ estimatePose(c: HTMLCanvasElement): Promise<{ posenetOutput: Float32Array }>; predict(o: Float32Array): Promise<Pred[]> }> } };
    const model = await w.tmPose.load('model.json', 'metadata.json');
    const out: number[][] = [];
    for (const b64 of b64s) {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
      c.getContext('2d')!.drawImage(img, 0, 0);
      const { posenetOutput } = await model.estimatePose(c);
      out.push((await model.predict(posenetOutput)).map((p) => Math.round(p.probability * 100)));
    }
    return { version: w.tf.version.tfjs, out };
  }, probes.map((p) => p.buffer.toString('base64')));

  expect(libPct.version).toBe('1.3.1');
  libPct.out.forEach((l, i) => {
    const app = appPct[i];
    expect(l.indexOf(Math.max(...l)), `probe ${probes[i].name}: same top class`).toBe(app.indexOf(Math.max(...app)));
    l.forEach((v, k) => expect(Math.abs(v - app[k]), `probe ${probes[i].name} class ${k}: app ${app[k]}% vs library ${v}%`).toBeLessThanOrEqual(1));
  });
});
