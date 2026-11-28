// Downloads the base models into public/models so the app runs fully offline (CON-04).
// Same checkpoints as Teachable Machine (ADR-0003). Re-run only to update them.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MODELS = {
  'mobilenet_v2_035_224': 'https://storage.googleapis.com/teachable-machine-models/mobilenet_v2_weights_tf_dim_ordering_tf_kernels_0.35_224_no_top',
};

for (const [name, base] of Object.entries(MODELS)) {
  const dir = fileURLToPath(new URL(`../public/models/${name}/`, import.meta.url)); // independent of cwd
  mkdirSync(dir, { recursive: true });
  const res = await fetch(`${base}/model.json`);
  if (!res.ok) throw new Error(`${base}/model.json: HTTP ${res.status}`);
  const json = await res.json();
  writeFileSync(dir + 'model.json', JSON.stringify(json));
  for (const path of json.weightsManifest.flatMap((g) => g.paths)) {
    const r = await fetch(`${base}/${path}`);
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    writeFileSync(dir + path, Buffer.from(await r.arrayBuffer()));
  }
  console.log(`${name}: ok`);
}
