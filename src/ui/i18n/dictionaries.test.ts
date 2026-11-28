import { describe, expect, it } from 'vitest';
import { dictionaries } from './dictionaries';

const flatten = (o: object, prefix = ''): Record<string, unknown> =>
  Object.entries(o).reduce<Record<string, unknown>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' ? { ...acc, ...flatten(v, key) } : { ...acc, [key]: v };
  }, {});

describe('dictionaries (FR-SET-002)', () => {
  const vi = flatten(dictionaries.vi);
  const en = flatten(dictionaries.en);

  it('English has exactly the same keys as Vietnamese', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  });

  it('has no empty or non-string entries in any language', () => {
    for (const [lang, dict] of Object.entries({ vi, en })) {
      const bad = Object.entries(dict).filter(([, v]) => typeof v !== 'string' || v.trim() === '');
      expect(bad, lang).toEqual([]);
    }
  });
});
