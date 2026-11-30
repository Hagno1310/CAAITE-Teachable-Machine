// Base model for Audio projects (#14, ADR-0003): Speech Commands BROWSER_FFT 18w, bundled locally (CON-04).
// A sample is a 1-second spectrogram: 43 frames × 232 frequency bins (dB), frame-major — the input of the model.
// Embedding = the 2000-unit `dense_1` output, which is where @tensorflow-models/speech-commands cuts the base for
// transfer learning; the exported model is that truncated base + our head, so the library loads it (FR-EXP-002).
import * as tf from '@tensorflow/tfjs';

/** Spectrogram geometry and audio settings of the base model (speech-commands 0.4.0 BROWSER_FFT). */
export const SPEECH = {
  frames: 43,
  bins: 232,
  sampleRate: 44100,
  /** One frame per 1024 samples (≈ 23.2 ms); the analyser looks at the last 2048. */
  hop: 1024,
  analyserFftSize: 2048,
} as const;
export const SPECTROGRAM_SIZE = SPEECH.frames * SPEECH.bins;

/** Per-spectrogram z-score, exactly as speech-commands normalizes before predicting (browser_fft_utils normalize). */
export const normalise = (x: tf.Tensor) => tf.tidy(() => {
  const { mean, variance } = tf.moments(x);
  return x.sub(mean).div(variance.sqrt().add(tf.backend().epsilon()));
});

export type SpeechEmbedder = {
  /** spectrogram: SPECTROGRAM_SIZE floats (dB, frame-major), not normalized. */
  embed(spectrogram: Float32Array): Promise<Float32Array>;
  /** The bundled model as read from disk (topology + weight bytes): export reuses it instead of reading the GPU. */
  artifacts: tf.io.ModelArtifacts;
  dispose(): void;
};

export async function loadSpeechEmbedder(source: string | tf.io.IOHandler): Promise<SpeechEmbedder> {
  await tf.ready();
  const handler = typeof source === 'string' ? tf.io.browserHTTPRequest(source) : source;
  const artifacts = await handler.load!();
  const full = await tf.loadLayersModel(tf.io.fromMemory(artifacts));
  const base = tf.model({ inputs: full.inputs, outputs: full.getLayer('dense_1').output });
  const run = (spec: Float32Array) => tf.tidy(() => base.predict(normalise(tf.tensor4d(spec, [1, SPEECH.frames, SPEECH.bins, 1]))) as tf.Tensor);
  run(Float32Array.from({ length: SPECTROGRAM_SIZE }, (_, i) => -100 + (i % 7))).dispose(); // warm-up
  return {
    async embed(spectrogram) {
      const out = run(spectrogram);
      try { return (await out.data()) as Float32Array; } finally { out.dispose(); }
    },
    artifacts,
    dispose: () => full.dispose(),
  };
}

/** Paints one frame as column `x` of an RGBA image `width` wide (low frequencies at the bottom). The heatmap ramp is
 *  data visualisation (like webcam pixels), not UI colour: it stays the same in both themes. */
export function paintFrame(px: Uint8ClampedArray, width: number, x: number, frame: Float32Array, at = 0): void {
  for (let b = 0; b < SPEECH.bins; b++) {
    const v = Math.max(0, Math.min(1, (frame[at + b] + 100) / 80)); // -100…-20 dB
    const o = ((SPEECH.bins - 1 - b) * width + x) * 4;
    px[o] = 30 + 200 * v; px[o + 1] = 60 + 170 * v * v; px[o + 2] = 120 + 120 * (1 - v); px[o + 3] = 255;
  }
}

/** A 1-second spectrogram as RGBA pixels (frames wide × bins tall), for its sample thumbnail. */
export function spectrogramPixels(spec: Float32Array): Uint8ClampedArray {
  const px = new Uint8ClampedArray(SPEECH.frames * SPEECH.bins * 4);
  for (let f = 0; f < SPEECH.frames; f++) paintFrame(px, SPEECH.frames, f, spec, f * SPEECH.bins);
  return px;
}
