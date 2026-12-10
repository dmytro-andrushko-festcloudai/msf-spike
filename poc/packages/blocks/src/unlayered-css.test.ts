import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('.', import.meta.url).pathname;

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? cssFiles(join(dir, e.name)) : e.name.endsWith('.css') ? [join(dir, e.name)] : []));
}

function withoutLayers(css: string): string {
  let out = '';
  let i = 0;
  for (const m of css.matchAll(/@layer[^{;]*\{/g)) {
    out += css.slice(i, m.index);
    let depth = 1;
    let j = m.index! + m[0].length;
    while (depth > 0 && j < css.length) depth += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0, j++;
    i = j;
  }
  return out + css.slice(i);
}

describe('unlayered block CSS', () => {
  // The editor canvas reset (editor/src/canvas-reset.css) has a specificity of (0,0,4): an unlayered rule with a lower one loses to it.
  it('has no :where() selector, which would lose to the canvas reset', () => {
    const offenders = cssFiles(SRC).filter((file) => {
      const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      return withoutLayers(css).includes(':where(');
    });
    expect(offenders).toEqual([]);
  });
});
