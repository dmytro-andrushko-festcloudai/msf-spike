import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ThemedFrame } from './themed-frame';

describe('ThemedFrame', () => {
  it('wraps the canvas in the same theme-root wrapper renderPage uses', () => {
    const out = renderToStaticMarkup(createElement(ThemedFrame, { theme: { primary: '#6f4e37' } }, createElement('i', null, 'x')));
    expect(out).toMatch(/^<div class="theme-root" style="[^"]*--color-primary:#6f4e37/);
    expect(out).toContain('background:var(--color-bg)');
    expect(out).toContain('--color-on-primary:#ffffff');
    expect(out).toContain('<i>x</i>');
  });
  it('renders the bare children without a theme', () => {
    expect(renderToStaticMarkup(createElement(ThemedFrame, { theme: null }, createElement('i', null, 'x')))).toBe('<i>x</i>');
  });
});
