// Spike #1 — throwaway. Measures WebView capabilities; NOT production code.
// Models load from Google CDNs here (spike only); the real app bundles them (CON-04).
import * as tf from '@tensorflow/tfjs';
import * as posenet from '@tensorflow-models/posenet';
import * as speech from '@tensorflow-models/speech-commands';

const out = document.getElementById('out')!;
const video = document.getElementById('v') as HTMLVideoElement;
const results: Record<string, unknown> = {};

function report(key: string, value: unknown) {
  results[key] = value;
  out.textContent = JSON.stringify(results, null, 2);
  // Picked up via `adb logcat` (Capacitor/Console) so measurements can be collected without copy-paste.
  console.log('[SPIKE]', key, JSON.stringify(value));
}

const stats = (ms: number[]) => {
  const s = [...ms].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  return { n: s.length, meanMs: +mean.toFixed(1), p50Ms: +s[Math.floor(s.length * 0.5)].toFixed(1), p95Ms: +s[Math.floor(s.length * 0.95)].toFixed(1), fps: +(1000 / mean).toFixed(1) };
};

async function openCamera(facingMode: 'user' | 'environment') {
  (video.srcObject as MediaStream | null)?.getTracks().forEach((t) => t.stop());
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode, width: 640, height: 480 }, audio: false });
  video.srcObject = stream;
  await video.play();
  const s = stream.getVideoTracks()[0].getSettings();
  return { ok: true, facingMode: s.facingMode ?? facingMode, width: s.width, height: s.height, frameRate: s.frameRate };
}

const tests: Record<string, () => Promise<void>> = {
  async info() {
    await tf.ready();
    const gl = document.createElement('canvas').getContext('webgl2');
    report('info', {
      ua: navigator.userAgent,
      cores: navigator.hardwareConcurrency,
      deviceMemoryGB: (navigator as any).deviceMemory,
      webgl2: !!gl,
      tfBackend: tf.getBackend(),
      tfVersion: tf.version.tfjs,
    });
  },

  async camera() {
    const r: Record<string, unknown> = {};
    try { r.front = await openCamera('user'); } catch (e) { r.front = { ok: false, error: String(e) }; }
    try { r.back = await openCamera('environment'); } catch (e) { r.back = { ok: false, error: String(e) }; }
    const devices = await navigator.mediaDevices.enumerateDevices();
    r.videoInputs = devices.filter((d) => d.kind === 'videoinput').length;
    r.audioInputs = devices.filter((d) => d.kind === 'audioinput').length;
    report('camera', r);
  },

  async mic() {
    const r: Record<string, unknown> = {};
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      r.trackSampleRate = stream.getAudioTracks()[0].getSettings().sampleRate;
      const ctx = new AudioContext();
      r.audioContextSampleRate = ctx.sampleRate;
      await ctx.close();
      stream.getTracks().forEach((t) => t.stop());
      r.getUserMedia = 'ok';
    } catch (e) { r.getUserMedia = String(e); }
    try {
      const rec = speech.create('BROWSER_FFT');
      await rec.ensureModelLoaded();
      r.recognizerParams = rec.params();
      r.wordLabels = rec.wordLabels().length;
      let frames = 0;
      let maxScore = 0;
      await rec.listen(async (res) => { frames++; maxScore = Math.max(maxScore, ...(res.scores as Float32Array)); }, { probabilityThreshold: 0, invokeCallbackOnNoiseAndUnknown: true, overlapFactor: 0.5 });
      out.textContent = 'Đang nghe 5 giây — hãy nói "one", "two", "yes"…';
      await new Promise((ok) => setTimeout(ok, 5000));
      await rec.stopListening();
      r.speechCommands = { ok: frames > 0, callbacksIn5s: frames, maxScore: +maxScore.toFixed(3) };
    } catch (e) { r.speechCommands = { ok: false, error: String(e) }; }
    report('mic', r);
  },

  async pose() {
    await openCamera('user'); // camera test leaves the back camera open
    const net = await posenet.load({ architecture: 'MobileNetV1', outputStride: 16, inputResolution: 257, multiplier: 0.75 });
    for (let i = 0; i < 5; i++) await net.estimateSinglePose(video); // warm-up (shader compile)
    const ms: number[] = [];
    let detected = 0;
    for (let i = 0; i < 100; i++) {
      const t0 = performance.now();
      const p = await net.estimateSinglePose(video, { flipHorizontal: false });
      ms.push(performance.now() - t0);
      if (p.score > 0.3) detected++;
    }
    net.dispose();
    report('pose', { ...stats(ms), personDetectedFrames: detected, backend: tf.getBackend() });
  },

  async embed() {
    await openCamera('user'); // camera test leaves the back camera open
    const t0 = performance.now();
    const base = await tf.loadLayersModel('https://storage.googleapis.com/teachable-machine-models/mobilenet_v2_weights_tf_dim_ordering_tf_kernels_0.35_224_no_top/model.json');
    const trunk = tf.model({ inputs: base.inputs, outputs: base.getLayer('out_relu').output });
    const loadMs = performance.now() - t0;
    const embedOnce = () => tf.tidy(() => {
      const img = tf.browser.fromPixels(video);
      const size = Math.min(img.shape[0], img.shape[1]);
      const fh = size / img.shape[0], fw = size / img.shape[1]; // centre square crop
      const crop = tf.image.cropAndResize(img.expandDims<tf.Tensor4D>(0).toFloat(), [[(1 - fh) / 2, (1 - fw) / 2, (1 + fh) / 2, (1 + fw) / 2]], [0], [224, 224]);
      const x = crop.div(127.5).sub(1);
      return (trunk.predict(x) as tf.Tensor).mean([1, 2]);
    });
    for (let i = 0; i < 3; i++) (await embedOnce()).dispose();
    const ms: number[] = [];
    let dim = 0;
    for (let i = 0; i < 30; i++) {
      const t = performance.now();
      const e = embedOnce();
      await e.data(); // force GPU sync so timing is real
      ms.push(performance.now() - t);
      dim = e.shape[1] as number;
      e.dispose();
    }
    base.dispose();
    report('embed', { modelLoadMs: Math.round(loadMs), embeddingDim: dim, ...stats(ms) });
  },

  async train() {
    const rows = [];
    const baseTensors = tf.memory().numTensors;
    for (const n of [100, 300, 500, 1000]) {
      const before = tf.memory().numBytes;
      let peak = before;
      const xs = tf.randomNormal([n, 1280]);
      const ys = tf.tidy(() => tf.oneHot(tf.tensor1d(Array.from({ length: n }, (_, i) => i % 2), 'int32'), 2));
      const head = tf.sequential({ layers: [
        tf.layers.dense({ inputShape: [1280], units: 100, activation: 'relu' }),
        tf.layers.dense({ units: 2, activation: 'softmax' }),
      ] });
      head.compile({ optimizer: tf.train.adam(0.001), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });
      const t0 = performance.now();
      await head.fit(xs, ys, { epochs: 50, batchSize: 16, validationSplit: 0.15, callbacks: { onEpochEnd: async () => { peak = Math.max(peak, tf.memory().numBytes); await tf.nextFrame(); } } });
      const trainMs = performance.now() - t0;
      // Embeddings at rest: what a project of n samples costs in memory before training.
      const embeddingsMB = (n * 1280 * 4) / 1e6;
      xs.dispose(); ys.dispose(); head.dispose();
      rows.push({ samples: n, trainSec: +(trainMs / 1000).toFixed(1), tfPeakMB: +((peak - before) / 1e6).toFixed(1), embeddingsMB: +embeddingsMB.toFixed(1), leakedTensorsSinceStart: tf.memory().numTensors - baseTensors });
      out.textContent = `Huấn luyện ${n} mẫu xong…`;
    }
    const jsHeap = (performance as any).memory?.usedJSHeapSize;
    report('train', { epochs: 50, batchSize: 16, rows, jsHeapMB: jsHeap ? +(jsHeap / 1e6).toFixed(1) : null });
  },

  async all() {
    for (const k of ['info', 'camera', 'mic', 'pose', 'embed', 'train']) await run(k);
  },
};

async function run(key: string) {
  out.textContent = `Đang chạy ${key}…`;
  try { await tests[key](); } catch (e) { report(key, { ok: false, error: String(e) }); }
}

document.querySelectorAll<HTMLButtonElement>('button[data-t]').forEach((b) => b.addEventListener('click', () => run(b.dataset.t!)));
document.getElementById('copy')!.addEventListener('click', () => navigator.clipboard.writeText(JSON.stringify(results, null, 2)));
