import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findCyrillic } from './check-english-ui.mjs';

describe('check-english-ui', () => {
  let base;
  let src;
  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), 'english-ui-'));
    src = join(base, 'apps/storefront/src');
    mkdirSync(src, { recursive: true });
  });
  afterEach(() => rmSync(base, { recursive: true, force: true }));

  const roots = ['apps/storefront/src'];

  it('reports a line with Cyrillic text', () => {
    writeFileSync(join(src, 'a.ts'), "const a = 'ok';\nconst b = 'Привіт';\n");
    const hits = findCyrillic(base, roots);
    expect(hits.map((h) => [h.file, h.line])).toEqual([[join(src, 'a.ts'), 2]]);
  });

  it('skips lines marked uk-input', () => {
    writeFileSync(join(src, 'a.ts'), "const b = /привіт/; // uk-input\n");
    expect(findCyrillic(base, roots)).toEqual([]);
  });

  it('skips the slug romanization files', () => {
    writeFileSync(join(src, 'slug.ts'), "const m = { я: 'ya' };\n");
    writeFileSync(join(src, 'slug.spec.ts'), "it('Привіт', () => {});\n");
    expect(findCyrillic(base, roots)).toEqual([]);
  });

  it('skips markdown files', () => {
    writeFileSync(join(src, 'notes.md'), 'Привіт\n');
    expect(findCyrillic(base, roots)).toEqual([]);
  });

  it('expands a star in a root', () => {
    mkdirSync(join(base, 'packages/x/src'), { recursive: true });
    writeFileSync(join(base, 'packages/x/src/a.ts'), "const a = 'Так';\n");
    expect(findCyrillic(base, ['packages/*/src'])).toHaveLength(1);
  });
});
