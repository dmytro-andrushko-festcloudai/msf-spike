import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the editor style panel', () => {
  const editorDir = new URL('../../../../packages/blocks/src/editor/', import.meta.url);
  const files = readdirSync(editorDir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.test.tsx'));

  it('covers every non-test source file of the blocks editor folder', () => {
    expect(files).toEqual(expect.arrayContaining(['adaptive-field.tsx', 'device.ts', 'style-fields.tsx', 'write-at.ts']));
  });

  it.each(files)('%s does not value-import @msf/data (the editor runs in the browser)', (file) => {
    const source = readFileSync(new URL(file, editorDir), 'utf8');
    expect(source).not.toMatch(/^import (?!type\b)[^\n]*from '@msf\/data'/m);
  });

  it('keeps the Puck-connected field a client module, so the server config never loads Puck\'s editor bundle', () => {
    expect(readFileSync(new URL('adaptive-field.tsx', editorDir), 'utf8').startsWith("'use client'")).toBe(true);
    for (const file of ['device.ts', 'style-fields.tsx', 'write-at.ts']) {
      expect(readFileSync(new URL(file, editorDir), 'utf8')).not.toMatch(/import (?!type\b)[^\n]*from '@puckeditor\/core'/);
    }
  });
});
