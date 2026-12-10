import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

function groups(css: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const key = selector!.split(',').map((s) => s.trim()).join(', ');
    const decls = [...body!.matchAll(/(--[a-z0-9-]+):\s*(.+);/g)].map((m) => `${m[1]}: ${m[2]}`);
    if (decls.length > 0) out.set(key, [...(out.get(key) ?? []), ...decls]);
  }
  return out;
}

describe('canvas-tokens.css', () => {
  const canvas = groups(read('./canvas-tokens.css'));
  const site = groups(read('../../blocks/src/tokens.css'));

  it('declares every token of blocks/src/tokens.css with the same value, in the same selector group', () => {
    const asCanvas = new Map([...site].map(([selector, decls]) => [selector.replace(/(^|, )\:root/, '$1.msf-canvas'), decls]));
    expect(canvas).toEqual(asCanvas);
  });
  it('keeps the derived tokens on .theme-root, where the themed page recomputes them', () => {
    expect([...canvas.keys()]).toContain('.msf-canvas, .theme-root');
  });
  it('does not use :root or body', () => {
    expect(read('./canvas-tokens.css')).not.toMatch(/:root|^body\s*\{/m);
  });
});
