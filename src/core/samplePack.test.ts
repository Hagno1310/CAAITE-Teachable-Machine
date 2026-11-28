import { strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readSamplePack, writeSamplePack } from './samplePack';

const jpeg = (n: number) => Uint8Array.from([0xff, 0xd8, n, 0xff, 0xd9]);

describe('sample pack (FR-CLS-007)', () => {
  it('round-trips every sample in order', () => {
    const pack = writeSamplePack([jpeg(1), jpeg(2), jpeg(3)]);
    expect(Object.keys(unzipSync(pack))).toEqual(['sample-0001.jpg', 'sample-0002.jpg', 'sample-0003.jpg']);
    const r = readSamplePack(pack);
    expect(r).toEqual({ ok: true, images: [
      { name: 'sample-0001.jpg', bytes: jpeg(1), type: 'image/jpeg' },
      { name: 'sample-0002.jpg', bytes: jpeg(2), type: 'image/jpeg' },
      { name: 'sample-0003.jpg', bytes: jpeg(3), type: 'image/jpeg' },
    ], skipped: [] });
  });
});

describe('reading a pack (FR-SMP-006)', () => {
  it('keeps root-level PNG/JPG/BMP, skips other files and anything in subfolders, with a reason each', () => {
    const pack = zipSync({
      'a.png': jpeg(1),
      'B.JPEG': jpeg(2),
      'c.bmp': jpeg(3),
      'notes.txt': strToU8('hi'),
      'more/d.jpg': jpeg(4),
      'more/': new Uint8Array(),
    });
    const r = readSamplePack(pack);
    if (!r.ok) throw new Error(r.error);
    expect(r.images.map((i) => [i.name, i.type])).toEqual([['a.png', 'image/png'], ['B.JPEG', 'image/jpeg'], ['c.bmp', 'image/bmp']]);
    expect(r.skipped).toEqual([{ name: 'notes.txt', reason: 'unsupported' }, { name: 'more/d.jpg', reason: 'nested' }]);
  });

  it('does not mistake names like built-in object properties for image types', () => {
    const r = readSamplePack(zipSync({ 'x.constructor': jpeg(1), 'y.tostring': jpeg(2) }));
    if (!r.ok) throw new Error(r.error);
    expect(r.images).toEqual([]);
    expect(r.skipped.map((s) => s.reason)).toEqual(['unsupported', 'unsupported']);
  });

  it('rejects the whole pack when it is damaged, unsafe or too large', () => {
    expect(readSamplePack(Uint8Array.from([9, 9, 9]))).toEqual({ ok: false, error: 'corrupt' });
    expect(readSamplePack(zipSync({ '../x.jpg': jpeg(1) }))).toEqual({ ok: false, error: 'unsafe' });
    const many = zipSync(Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`${i}.jpg`, jpeg(i)])));
    expect(readSamplePack(many, { maxEntries: 5, maxTotalBytes: 1e9 })).toEqual({ ok: false, error: 'tooLarge' });
  });
});
