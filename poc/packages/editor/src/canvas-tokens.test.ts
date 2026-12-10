import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const declarations = (file: string) =>
  new Map([...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(/^\s+(--[a-z0-9-]+):\s*(.+);$/gm)].map((m) => [m[1], m[2]]));

describe('canvas-tokens.css', () => {
  it('declares every token of blocks/src/tokens.css with the same value', () => {
    expect(declarations('./canvas-tokens.css')).toEqual(declarations('../../blocks/src/tokens.css'));
  });
  it('scopes them to the canvas instead of :root', () => {
    const css = readFileSync(new URL('./canvas-tokens.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toContain('.msf-canvas {');
    expect(css).not.toMatch(/:root|^body\s*\{/m);
  });
});
