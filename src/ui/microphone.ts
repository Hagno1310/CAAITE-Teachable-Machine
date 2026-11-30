// Microphone (IF-03) → spectrogram frames for Audio projects (#14), the way speech-commands BROWSER_FFT sees sound:
// AnalyserNode (fftSize 2048, no smoothing), getFloatFrequencyData, first 232 bins, one frame per 1024 samples.
// Unlike the library's setInterval, frames are taken on the audio clock (ScriptProcessor of 1024): no jitter.
import { SPEECH } from '../core/speech';

/** Stands in for -Infinity dB (digital silence): below anything a real microphone reads. */
const SILENCE_DB = -160;

export type Mic = {
  /** The context's real rate: 44 100 Hz when the device honours the request (R-03). */
  sampleRate: number;
  close(): void;
};

/**
 * Opens the microphone and calls `onFrame` with each new spectrogram frame (SPEECH.bins dB values).
 * `onEnded` fires when the stream stops without us closing it (unplugged, permission revoked).
 */
export async function openMicrophone(onFrame: (frame: Float32Array) => void, onEnded: () => void): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no mediaDevices'), { name: 'NotFoundError' });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, video: false });
  let ctx: AudioContext | null = null;
  try {
    // R-03 (spike #1): phones run at 48 kHz but the model expects 44.1 kHz; the context resamples the microphone.
    ctx = new AudioContext({ sampleRate: SPEECH.sampleRate });
    await ctx.resume().catch(() => {});
    return wire(ctx, stream, onFrame, onEnded);
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop()); // never leave the microphone on after a failure
    ctx?.close().catch(() => {});
    throw e;
  }
}

function wire(ctx: AudioContext, stream: MediaStream, onFrame: (frame: Float32Array) => void, onEnded: () => void): Mic {
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = SPEECH.analyserFftSize;
  analyser.smoothingTimeConstant = 0;
  // ponytail: ScriptProcessorNode is deprecated but runs everywhere (Android WebView too); it only ticks the clock
  // here. An AudioWorklet would need a separate module file — switch if a browser ever drops it.
  const tick = ctx.createScriptProcessor(SPEECH.hop, 1, 1);
  const freq = new Float32Array(analyser.frequencyBinCount);
  tick.onaudioprocess = () => {
    analyser.getFloatFrequencyData(freq);
    // Digital silence reads -Infinity dB. speech-commands drops such frames, which would stall "Ghi 5 giây" on a
    // muted microphone; only those -Infinity bins become SILENCE_DB, so every real reading stays as the library sees it.
    const frame = freq.slice(0, SPEECH.bins);
    for (let i = 0; i < frame.length; i++) if (frame[i] === -Infinity) frame[i] = SILENCE_DB;
    onFrame(frame);
  };
  const silent = ctx.createGain();
  silent.gain.value = 0; // a ScriptProcessor only runs when connected to the destination
  source.connect(analyser);
  analyser.connect(tick);
  tick.connect(silent);
  silent.connect(ctx.destination);

  let closed = false;
  stream.getAudioTracks()[0]?.addEventListener('ended', () => { if (!closed) onEnded(); });
  // A phone call (Android) suspends the context instead of ending the track: frames stop, so treat it as lost.
  ctx.onstatechange = () => { if (!closed && ctx.state !== 'running') onEnded(); };
  return {
    sampleRate: ctx.sampleRate,
    close() {
      closed = true;
      ctx.onstatechange = null;
      tick.onaudioprocess = null;
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    },
  };
}
