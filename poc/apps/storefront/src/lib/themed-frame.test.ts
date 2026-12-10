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
    expect(out).toMatch(/^<div translate="no" class="theme-root" style="[^"]*--color-primary:#6f4e37/);
    expect(out).toContain('background:var(--color-bg)');
    expect(out).toContain('--color-on-primary:#ffffff');
    expect(out).toContain('<i>x</i>');
  });
  it('renders the same wrapper with default colours before the theme is loaded', () => {
    const out = render(null);
    expect(out).toMatch(/^<div translate="no" class="theme-root" style="[^"]*min-height:100vh/);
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

describe('canvas CSS selectors', () => {
  const selectors = CANVAS_CSS.split('}').map((r) => r.split('{')[0]!.trim()).filter(Boolean);
  // Every compound selector, also inside :where(), :has() and :not(), split at combinators.
  const compounds = (selector: string) => selector.split(/[\s>+~(),]+/).map((c) => c.replace(/\)+$/, '')).filter(Boolean);

  it('target Puck through data attributes only: every class is our own theme-root, never a Puck class name', () => {
    expect(selectors.length).toBeGreaterThanOrEqual(4);
    for (const selector of selectors) {
      for (const compound of compounds(selector)) {
        const classes = compound.match(/\.[\w-]+/g) ?? [];
        for (const cls of classes) expect(cls, `${compound} in ${selector}`).toBe('.theme-root');
        expect(compound, selector).not.toMatch(/#/);
        for (const attr of compound.match(/\[[^\]]*\]/g) ?? []) expect(attr, selector).toMatch(/^\[data-puck-[\w-]+(=[^\]]*)?\]$/);
      }
    }
  });

  it('keeps the footer rule off Stacks: only legacy wrappers, which have no dropzone attribute', () => {
    const rule = selectors.find((s) => s.includes(':has(> footer)'))!;
    expect(rule).toContain(':not([data-puck-dropzone])');
  });

  it('turns the root zone into the flex column the site page is, and lets a Footer reach the bottom', () => {
    expect(CANVAS_CSS).toMatch(/\.theme-root > \[data-puck-dropzone\]\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column[^}]*flex:\s*1/);
    expect(CANVAS_CSS).toMatch(/:has\(> footer\)\s*\{\s*margin-top:\s*auto/);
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
