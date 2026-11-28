// TF.js backend choice (FR-DEV-003): WebGL when the device has WebGL2, otherwise WASM (slower, but works).
// The WASM binaries are bundled by Vite (`?url`) so the fallback stays offline (CON-01).
import * as tf from '@tensorflow/tfjs';
import { setWasmPaths } from '@tensorflow/tfjs-backend-wasm';
import wasm from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';
import wasmSimd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';
import wasmThreadedSimd from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url';

setWasmPaths({ 'tfjs-backend-wasm.wasm': wasm, 'tfjs-backend-wasm-simd.wasm': wasmSimd, 'tfjs-backend-wasm-threaded-simd.wasm': wasmThreadedSimd });

export type Backend = 'webgl' | 'wasm';

const hasWebGL2 = () => {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
};

let decided: Promise<{ backend: Backend; fellBack: boolean }> | null = null;

/**
 * Picks the backend once per page. `fellBack` is true only for the call that made the automatic WebGL2 → WASM
 * fallback, so its notice is shown once (FR-DEV-003). Rejects when no backend can start.
 */
export function initBackend(): Promise<{ backend: Backend; fellBack: boolean }> {
  if (decided) return decided.then(() => ({ backend: tf.getBackend() as Backend, fellBack: false }));
  decided = (async () => {
    if (hasWebGL2() && (await tf.setBackend('webgl'))) return { backend: 'webgl' as const, fellBack: false };
    if (await tf.setBackend('wasm')) return { backend: 'wasm' as const, fellBack: true };
    decided = null;
    throw new Error('No TensorFlow.js backend could start');
  })();
  return decided;
}

/** FR-TRN-008 recovery: switch to WASM after a GPU failure. Models must be reloaded by the caller. */
export async function switchToWasm(): Promise<void> {
  if (!(await tf.setBackend('wasm'))) throw new Error('The WASM backend could not start');
}
