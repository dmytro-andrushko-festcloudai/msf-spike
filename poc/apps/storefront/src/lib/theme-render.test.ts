import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, themeFromPrimary, type SiteTheme } from '@msf/block-schema';
import { renderPage } from './render-page';

const tokens = readFileSync(new URL('../../../../packages/blocks/src/tokens.css', import.meta.url), 'utf8');
const page = { content: [], root: { props: {} } };
const html = (theme: SiteTheme) => renderToStaticMarkup(createElement('div', null, renderPage(page, theme)));

describe('renderPage', () => {
  it('puts the theme variables inline on <main> with the theme-root class and the page colours', () => {
    const out = html(themeFromPrimary('#0b5fff'));
    const main = /<main[^>]*>/.exec(out)![0];
    expect(main).toContain('class="theme-root"');
    expect(main).toContain('--color-primary-default:#0b5fff');
    expect(main).toContain('--color-on-primary:#ffffff');
    expect(main).toContain('--color-on-secondary:#111111');
    expect(main).toContain('background:var(--color-bg)');
    expect(main).toContain('color:var(--color-text)');
    expect(main).toContain('min-height:100vh');
    expect(main).toContain('flex-direction:column');
  });
  it('lets the theme set the page background and text colours inline', () => {
    const main = /<main[^>]*>/.exec(html({ ...DEFAULT_THEME, neutrals: { bg: '#000000', surface: '#111111', text: '#ffffff' } }))![0];
    expect(main).toContain('--color-bg:#000000');
    expect(main).toContain('--color-text:#ffffff');
  });
  it('renders the default theme for stored data that is not a grouped theme', () => {
    expect(html({} as SiteTheme)).toBe(html(DEFAULT_THEME));
    expect(html({ primary: '#ff0000' } as never)).toBe(html(DEFAULT_THEME));
  });
});

describe('tokens.css derived tokens', () => {
  // A custom property whose value uses var() is resolved where it is declared, so derived tokens on :root
  // alone would keep the default colours under a <main> override. They must also be declared on .theme-root.
  const rules = [...tokens.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
  const declaring = (token: string) => rules.filter((r) => new RegExp(`${token}\\s*:`).test(r.body));

  it('--color-muted is declared on :root and on .theme-root', () => {
    const selectors = declaring('--color-muted').flatMap((r) => r.selector.split(',').map((s) => s.trim()));
    expect(selectors).toContain(':root');
    expect(selectors).toContain('.theme-root');
  });

  it('declares the colours of the theme on :root only, so the inline override on <main> is the one the derived tokens see', () => {
    for (const token of ['--color-primary-default', '--color-bg', '--color-text']) {
      const selectors = declaring(token).flatMap((r) => r.selector.split(',').map((s) => s.trim()));
      expect(selectors, token).not.toContain('.theme-root');
    }
  });
});
