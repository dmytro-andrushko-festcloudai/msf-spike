import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// A Webpack remote without Next.js and without the data package must be able to consume both packages.
const ALLOWED = ['react', 'react-dom', 'zod', 'stylis', '@base-ui/react', '@puckeditor/core', '@poc/blocks', '@poc/block-schema'];

const packagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const roots = ['blocks', 'block-schema'].map((p) => join(packagesDir, p, 'src'));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test(-d)?\.tsx?$/.test(name) ? [path] : [];
  });
}

const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)|\brequire\(\s*['"]([^'"]+)['"]\s*\)/g;

function specifiers(file: string): string[] {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(IMPORT)].map((m) => (m[1] ?? m[2] ?? m[3] ?? m[4])!);
}

const allowed = (spec: string) => spec.startsWith('.') || ALLOWED.some((a) => spec === a || spec.startsWith(`${a}/`));

describe('block packages are host-agnostic', () => {
  const files = roots.flatMap(sourceFiles);

  it('scans the source of both packages', () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it('imports only react, react-dom, zod, stylis, @base-ui/react, @puckeditor/core and each other', () => {
    const offenders = files.flatMap((file) =>
      specifiers(file)
        .filter((spec) => !allowed(spec))
        .map((spec) => `${relative(packagesDir, file)} imports ${spec}`),
    );
    expect(offenders).toEqual([]);
  });

  it('detects forbidden imports', () => {
    const forbidden = ['next/link', '@poc/data', '@meta4/ui', '@mui/material', 'lodash'];
    expect(forbidden.filter(allowed)).toEqual([]);
  });
});
