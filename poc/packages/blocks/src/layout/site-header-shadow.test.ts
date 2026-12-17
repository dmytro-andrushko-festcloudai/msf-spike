import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./site-header.module.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('the shadow under a header that has been scrolled', () => {
  it('comes from one dark colour token, at the top as well as once the page is scrolled', () => {
    expect(css.match(/--header-shadow-color:/g)).toHaveLength(1);
    const rule = css.match(/\.root\[data-overlay\]:not\(\[data-after='fade'\]\)\s*\{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('box-shadow: 0 4px 16px var(--header-shadow-color)');
    expect(rule).not.toContain('data-scrolled');
  });
  it('writes no literal colour in the overlay rules', () => {
    const overlay = css.slice(css.indexOf('.root[data-overlay] {'));
    expect(overlay.match(/box-shadow:[^;]*rgb\(/g) ?? []).toHaveLength(0);
  });
});
