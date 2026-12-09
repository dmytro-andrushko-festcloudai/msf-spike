import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CANVAS_CSS, CanvasFrame, CanvasTheme, withCanvasFrame } from './themed-frame';

const render = (theme: Record<string, string> | null) => {
  const frame = createElement(CanvasFrame, null, createElement('i', null, 'x'));
  return renderToStaticMarkup(theme ? createElement(CanvasTheme, { value: theme }, frame) : frame);
};

describe('CanvasFrame', () => {
  it('wraps the canvas in the same theme-root wrapper renderPage uses', () => {
    const out = render({ primary: '#6f4e37' });
    expect(out).toMatch(/^<div class="theme-root" style="[^"]*--color-primary:#6f4e37/);
    expect(out).toContain('background:var(--color-bg)');
    expect(out).toContain('--color-on-primary:#ffffff');
    expect(out).toContain('<i>x</i>');
  });
  it('renders the same wrapper with default colours before the theme is loaded', () => {
    const out = render(null);
    expect(out).toMatch(/^<div class="theme-root" style="[^"]*min-height:100vh/);
    expect(out).toContain('background:var(--color-bg)');
    expect(out).not.toContain('--color-primary:');
    expect(out.replace(/style="[^"]*"/, '')).toBe(render({ primary: '#6f4e37' }).replace(/style="[^"]*"/, ''));
  });
});

describe('canvas CSS', () => {
  it('hides stray <style> elements inside the canvas, whatever a parent customCss does to its children', () => {
    expect(CANVAS_CSS).toMatch(/\.theme-root style\s*\{\s*display:\s*none\s*!important/);
    expect(render(null)).toContain(`<style>${CANVAS_CSS}</style>`);
  });
});

describe('canvas CSS and Puck slots', () => {
  const rule = /:where\(\[data-puck-component\]\)\[data-puck-dropzone\]\s*\{([^}]*)\}/.exec(CANVAS_CSS)?.[1] ?? '';

  it('undoes the 100% width and height Puck gives every slot root, so a hug Stack hugs as on the site', () => {
    expect(rule).toMatch(/width:\s*auto/);
    expect(rule).toMatch(/height:\s*auto/);
  });

  it('leaves the empty-slot minimum height and the generated atoms alone', () => {
    expect(rule).not.toMatch(/min-height/);
    // Zero specificity for the component part: a node's own width atom (two classes) must still win.
    expect(CANVAS_CSS).not.toMatch(/\.theme-root\s+\[data-puck-dropzone\]/);
  });
});

describe('withCanvasFrame', () => {
  it('keeps one iframe component identity whatever the other overrides are', () => {
    const a = withCanvasFrame({ headerActions: () => createElement('b') });
    const b = withCanvasFrame({ headerActions: () => createElement('b'), drawerItem: () => createElement('b') });
    expect(a.iframe).toBe(b.iframe);
    expect(a.iframe).toBe(CanvasFrame);
    expect(b.drawerItem).toBeDefined();
  });
});
