import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { renderPage } from './render-page';

const tokens = readFileSync(new URL('../../../../packages/blocks/src/tokens.css', import.meta.url), 'utf8');
const page = { content: [], root: { props: {} } };
const html = (theme: Record<string, string>) =>
  renderToStaticMarkup(createElement('div', null, renderPage(page, theme, () => [])));

describe('renderPage', () => {
  it('puts the theme variables inline on <main> with the theme-root class and the page colours', () => {
    const out = html({ primary: '#0b5fff', secondary: '#f59e0b' });
    const main = /<main[^>]*>/.exec(out)![0];
    expect(main).toContain('class="theme-root"');
    expect(main).toContain('--color-primary:#0b5fff');
    expect(main).toContain('--color-on-primary:#ffffff');
    expect(main).toContain('--color-on-secondary:#111111');
    expect(main).toContain('background:var(--color-bg)');
    expect(main).toContain('color:var(--color-text)');
    expect(main).toContain('min-height:100vh');
    expect(main).toContain('flex-direction:column');
  });
  it('lets the theme set the page background and text colours inline', () => {
    const main = /<main[^>]*>/.exec(html({ bg: '#000000', text: '#ffffff' }))![0];
    expect(main).toContain('--color-bg:#000000');
    expect(main).toContain('--color-text:#ffffff');
  });
});

describe('tokens.css derived tokens', () => {
  // A custom property whose value uses var() is resolved where it is declared, so derived tokens on :root
  // alone would keep the default primary under a <main> override. They must also be declared on .theme-root.
  const rules = [...tokens.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
  const declaring = (token: string) => rules.filter((r) => new RegExp(`${token}\\s*:`).test(r.body));

  it.each([
    '--color-primary-hover',
    '--color-primary-pressed',
    '--color-primary-disabled',
    '--color-primary-focus',
    '--color-secondary-hover',
    '--color-secondary-pressed',
    '--color-secondary-disabled',
    '--color-secondary-focus',
    '--color-muted',
  ])('%s is declared on :root and on .theme-root', (token) => {
    const selectors = declaring(token).flatMap((r) => r.selector.split(',').map((s) => s.trim()));
    expect(selectors).toContain(':root');
    expect(selectors).toContain('.theme-root');
  });

  it('declares the base colours on :root only, so the inline override on <main> is the one the derived tokens see', () => {
    const selectors = declaring('--color-primary').flatMap((r) => r.selector.split(',').map((s) => s.trim()));
    expect(selectors).not.toContain('.theme-root');
  });
});
