import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// NFR-MNT-001: core holds domain logic only. It must not depend on UI, platform or a UI framework,
// so it stays testable in Node and portable between Electron and Capacitor.
const FORBIDDEN = [/^react(-dom)?(\/|$)/, /^electron(\/|$)/, /^@capacitor\//, /(^|\/)(ui|platform)(\/|$)/];

const coreDir = join(import.meta.dirname);
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? sourceFiles(join(dir, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  );

describe('src/core import boundary (NFR-MNT-001)', () => {
  it('core modules import nothing from ui, platform, React, Electron or Capacitor', () => {
    const violations = sourceFiles(coreDir).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/(?:import|export)[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g)]
        .map((m) => m[1] ?? m[2] ?? m[3])
        .filter((spec) => FORBIDDEN.some((re) => re.test(spec)))
        .map((spec) => `${relative(coreDir, file)} -> ${spec}`),
    );
    expect(violations).toEqual([]);
  });
});
