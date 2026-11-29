// Renders CAAITE-logo.svg into the app icons (committed, so CI needs no renderer). Run after changing the logo:
//   node scripts/icons.mjs
// assets/icons/icon.png          -> Windows EXE (electron-builder)
// assets/icons/android/mipmap-*  -> Android launcher; scripts/patch-android.mjs copies them into android/
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const svg = `data:image/svg+xml;base64,${readFileSync('CAAITE-logo.svg').toString('base64')}`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<body></body>');

// Rasterise once, large, then downscale every icon from that with high-quality smoothing.
await page.evaluate(async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  const master = document.createElement('canvas');
  master.width = 2048;
  master.height = Math.round((2048 * img.naturalHeight) / img.naturalWidth);
  master.getContext('2d').drawImage(img, 0, 0, master.width, master.height);
  window.master = master;
}, svg);

/** Logo width as a share of the icon, and its rightward nudge. Tune by eye on the launcher (calibration knobs). */
const SCALE = { exe: 0.7, rounded: 0.64, round: 0.6, adaptive: 0.46 };
const OPTICAL_SHIFT = 0.035;

/** size px square on white, logo `scale` of the width; shape: square, circle or rounded. */
async function render(path, size, scale, shape = 'square') {
  const url = await page.evaluate(({ size, scale, shape, shift }) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.beginPath();
    if (shape === 'circle') g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    else g.roundRect(0, 0, size, size, shape === 'rounded' ? size * 0.22 : 0);
    g.fillStyle = '#fff';
    g.fill();
    const m = window.master;
    const w = size * scale, h = (w * m.height) / m.width;
    // The mark is heavier on the left (the swoosh): nudge it right so it looks centred (OPTICAL_SHIFT of the size).
    g.drawImage(m, (size - w) / 2 + size * shift, (size - h) / 2, w, h);
    return c.toDataURL('image/png');
  }, { size, scale, shape, shift: OPTICAL_SHIFT });
  writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
}

mkdirSync('assets/icons/android', { recursive: true });
await render('assets/icons/icon.png', 512, SCALE.exe, 'rounded');
for (const [d, n] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  const dir = `assets/icons/android/mipmap-${d}`;
  mkdirSync(dir, { recursive: true });
  await render(`${dir}/ic_launcher.png`, n, SCALE.rounded, 'rounded');
  await render(`${dir}/ic_launcher_round.png`, n, SCALE.round, 'circle');
  // Adaptive icon: 108dp canvas on the white ic_launcher_background; only the centre 66dp is always visible.
  await render(`${dir}/ic_launcher_foreground.png`, n * 2.25, SCALE.adaptive);
}
await browser.close();
console.log('icons written to assets/icons/');
