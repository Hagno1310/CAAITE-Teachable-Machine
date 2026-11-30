// Inference worker (#17, ADR-0006): the base model of the open project runs here, so its WebGL work never blocks the
// UI thread. The main thread sends frames (ImageBitmap) or spectrograms and gets features back; it also asks for model
// exports, since the base lives here. Messages are handled one at a time, in order.
import * as tf from '@tensorflow/tfjs';
import { loadExtractor, type Extractor } from '../core/extractor';
import type { Request, Response } from './protocol';

let extractor: Extractor | null = null;
let queue: Promise<unknown> = Promise.resolve();

const reply = (msg: Response, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

self.onmessage = (e: MessageEvent<Request>) => {
  const req = e.data;
  queue = queue.then(() => handle(req)).catch((err: unknown) => reply({ id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) }));
};

async function handle(req: Request) {
  switch (req.op) {
    case 'init': {
      // Same bar as the main thread (backend.ts): WebGL2. Anything less and the main thread takes over.
      if (typeof OffscreenCanvas === 'undefined' || !(await tf.setBackend('webgl')) || tf.env().getNumber('WEBGL_VERSION') !== 2) throw new Error('no WebGL2 in worker');
      extractor = await loadExtractor(req.type, req.modelUrl);
      return reply({ id: req.id, ok: true, op: 'init', backend: tf.getBackend() });
    }
    case 'extract': {
      if (!extractor) throw new Error('not initialised');
      try {
        const f = await extractor.extract(req.input);
        return reply({ id: req.id, ok: true, op: 'extract', features: f }, [f.embedding.buffer]);
      } finally {
        if (req.input instanceof ImageBitmap) req.input.close();
      }
    }
    case 'export': {
      if (!extractor) throw new Error('not initialised');
      const pkg = await extractor.exportPackage(req.head, req.classIds, req.labels);
      return reply({ id: req.id, ok: true, op: 'export', pkg }, [pkg['weights.bin']]);
    }
  }
}
