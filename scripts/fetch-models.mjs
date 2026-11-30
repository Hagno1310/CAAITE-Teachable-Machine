// Downloads the base models into public/models so the app runs fully offline (CON-04).
// Same checkpoints as Teachable Machine (ADR-0003). Re-run only to update them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// name -> [base URL, model json file]; saved locally as model.json next to its weight shards.
const MODELS = {
  'mobilenet_v2_035_224': ['https://storage.googleapis.com/teachable-machine-models/mobilenet_v2_weights_tf_dim_ordering_tf_kernels_0.35_224_no_top', 'model.json'],
  // Pose (#13): PoseNet MobileNetV1 0.75, output stride 16 — the checkpoint @teachablemachine/pose loads.
  'posenet_mobilenet_075_stride16': ['https://storage.googleapis.com/tfjs-models/savedmodel/posenet/mobilenet/float/075', 'model-stride16.json'],
  // Audio (#14): Speech Commands BROWSER_FFT 18w — the base @tensorflow-models/speech-commands 0.4.0 transfers from.
  'speech_commands_18w': ['https://storage.googleapis.com/tfjs-models/tfjs/speech-commands/v0.4/browser_fft/18w', 'model.json'],
};

for (const [name, [base, jsonName]] of Object.entries(MODELS)) {
  const dir = fileURLToPath(new URL(`../public/models/${name}/`, import.meta.url)); // independent of cwd
  mkdirSync(dir, { recursive: true });
  const res = await fetch(`${base}/${jsonName}`);
  if (!res.ok) throw new Error(`${base}/${jsonName}: HTTP ${res.status}`);
  const json = await res.json();
  // Shards are saved with a .bin extension: the Capacitor WebView answers extension-less paths with index.html.
  const local = (path) => (path.endsWith('.bin') ? path : `${path}.bin`);
  for (const path of json.weightsManifest.flatMap((g) => g.paths)) {
    const r = await fetch(`${base}/${path}`);
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    writeFileSync(dir + local(path), Buffer.from(await r.arrayBuffer()));
  }
  for (const g of json.weightsManifest) g.paths = g.paths.map(local);
  writeFileSync(dir + 'model.json', JSON.stringify(json));
  console.log(`${name}: ok`);
}
