// #15 performance benchmark against the SRS (NFR-PERF-001..004), on a real build:
//   node scripts/benchmark.mjs desktop [path\to\app.exe]   (default: release/win-unpacked, after `npm run dist:win`)
//   node scripts/benchmark.mjs android                     (debug APK installed and the device on adb; WebView debugging
//                                                           is only on in debug builds)
// Image project, 2 classes x 100 generated images, default settings (50 epochs), then the webcam preview.
// Desktop uses Chromium's fake camera; on Android point the phone's camera at anything. Prints one JSON line.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const { _electron, chromium } = createRequire(import.meta.url)('@playwright/test');
const [mode = 'desktop', exe = 'release/win-unpacked/CAAITE Teachable Machine.exe'] = process.argv.slice(2);
const PKG = 'vn.caaite.teachablemachine';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const profile = join(tmpdir(), `ctm-bench-${Date.now()}`); // desktop: fresh, then reused (GPU shader cache)

/** NFR-PERF-001: launch -> start screen usable (splash gone), then open an Image project -> base model loaded. */
async function launch() {
  let page, close;
  const t0 = Date.now();
  if (mode === 'desktop') {
    const app = await _electron.launch({ executablePath: exe, args: ['--use-fake-device-for-media-stream', `--user-data-dir=${profile}`] });
    page = await app.firstWindow();
    close = () => app.close();
  } else {
    adb('shell', 'am', 'force-stop', PKG);
    adb('shell', 'pm', 'grant', PKG, 'android.permission.CAMERA');
    adb('shell', 'am', 'start', '-n', `${PKG}/.MainActivity`);
    let pid = '';
    for (let i = 0; i < 100 && !pid; i++) { pid = (() => { try { return adb('shell', 'pidof', PKG); } catch { return ''; } })().split(/\s+/)[0] || ''; if (!pid) await wait(100); }
    adb('forward', 'tcp:9222', `localabstract:webview_devtools_remote_${pid}`);
    let browser;
    for (let i = 0; i < 100 && !browser; i++) browser = await chromium.connectOverCDP('http://127.0.0.1:9222').catch(() => wait(100).then(() => undefined));
    for (let i = 0; i < 100 && !page; i++) { page = browser.contexts()[0]?.pages()[0]; if (!page) await wait(100); }
    close = () => browser.close().catch(() => {});
  }
  await page.getByRole('button', { name: /Dự án hình ảnh/ }).click({ timeout: 60_000 });
  const startScreenMs = Date.now() - t0;
  const tOpen = Date.now();
  await page.getByRole('region', { name: 'Lớp 1' }).getByRole('button', { name: 'Tải ảnh lên' }).and(page.locator(':enabled')).waitFor({ timeout: 120_000 });
  return { page, close, startScreenMs, baseModelMs: Date.now() - tOpen };
}

// The first launch compiles the WebGL shaders (about 5 s on desktop); later launches reuse Chromium's shader cache.
const first = await launch();
await first.close();
const { page, close, startScreenMs, baseModelMs } = await launch();
const c1 = page.getByRole('region', { name: 'Lớp 1' }), c2 = page.getByRole('region', { name: 'Lớp 2' });

// NFR-PERF-003: longest main-thread task while 2 x 100 images are added. The images (noisy colour fields) are generated
// in the page first, so only the app's own work is observed.
const files = (rgb) => page.evaluate(({ rgb, key }) => {
  const dt = new DataTransfer();
  for (let i = 0; i < 100; i++) {
    const c = Object.assign(document.createElement('canvas'), { width: 224, height: 224 }), g = c.getContext('2d'), img = g.createImageData(224, 224);
    for (let p = 0; p < img.data.length; p += 4) { for (let k = 0; k < 3; k++) img.data[p + k] = rgb[k] + Math.random() * 60 - 30; img.data[p + 3] = 255; }
    g.putImageData(img, 0, 0);
    // toDataURL, not convertToBlob/toBlob: the async encoders take ~4 s per image in the Android WebView.
    const s = atob(c.toDataURL('image/png').split(',')[1]), b = new Uint8Array(s.length);
    for (let j = 0; j < s.length; j++) b[j] = s.charCodeAt(j);
    dt.items.add(new File([b], `${i}.png`, { type: 'image/png' }));
  }
  (window.__files ??= {})[key] = dt.files;
}, { rgb, key: rgb.join() });
await files([200, 50, 50]);
await files([50, 70, 200]);
await page.evaluate(() => {
  window.__long = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(e.duration))).observe({ type: 'longtask' });
});
const add = (region, rgb) => region.locator('input[type=file]').evaluate((input, key) => {
  input.files = window.__files[key];
  input.dispatchEvent(new Event('change', { bubbles: true }));
}, rgb.join());
await add(c1, [200, 50, 50]);
await c1.getByText('100 mẫu').waitFor({ timeout: 300_000 });
await add(c2, [50, 70, 200]);
await c2.getByText('100 mẫu').waitFor({ timeout: 300_000 });
const longTasks = await page.evaluate(() => window.__long);

// NFR-PERF-002: 2 x 100 samples, 50 epochs (the default).
const nextStep = (name) => page.getByRole('button', { name }).click({ timeout: 2000 }).catch(() => {}); // phone layout: one step at a time
await nextStep('Tiếp: Huấn luyện');
const tTrain = Date.now();
await page.getByRole('button', { name: 'Huấn luyện mô hình' }).click();
await page.getByText('✓ Đã huấn luyện xong').waitFor({ timeout: 600_000 });
const trainMs = Date.now() - tTrain;

// NFR-PERF-004: preview frame rate and predictions per second over 5 s (a prediction = one video frame drawn for it).
await nextStep('Tiếp: Chạy thử');
await page.getByRole('region', { name: 'Chạy thử' }).getByTestId('confidence').first().waitFor({ timeout: 60_000 });
await wait(2000);
const preview = await page.evaluate(() => new Promise((resolve) => {
  const P = CanvasRenderingContext2D.prototype, orig = P.drawImage;
  let preds = 0, frames = 0;
  P.drawImage = function (src, ...a) { if (src instanceof HTMLVideoElement) preds++; return orig.call(this, src, ...a); };
  const start = performance.now();
  const tick = (t) => {
    frames++;
    if (t - start < 5000) return requestAnimationFrame(tick);
    P.drawImage = orig;
    const s = (t - start) / 1000;
    resolve({ fps: +(frames / s).toFixed(1), predictionsPerSec: +(preds / s).toFixed(1) });
  };
  requestAnimationFrame(tick);
}));

console.log(JSON.stringify({
  mode, inference: await page.evaluate(() => document.documentElement.dataset.inference),
  firstLaunchMs: first.startScreenMs + first.baseModelMs, startScreenMs, baseModelMs, startupTotalMs: startScreenMs + baseModelMs, trainMs,
  longestTaskWhileAddingMs: Math.round(Math.max(0, ...longTasks)), longTasksOver100Ms: longTasks.filter((d) => d > 100).length, longTasks: longTasks.map(Math.round),
  ...preview,
}));
await close();
