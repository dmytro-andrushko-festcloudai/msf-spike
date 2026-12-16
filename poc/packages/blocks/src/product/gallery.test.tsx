// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ProductContext } from './context';
import { ProductGallery } from './gallery';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const product = (images: string[]): ProductContext => ({ id: 'p1', name: 'Tea', price: 5, currency: 'UAH', description: '', sku: '', images });
const IMAGES = ['/media/a.png', '/media/b.png', '/media/c.png'];
const props = { thumbnails: 'bottom' as const, aspectRatio: '1 / 1' };

describe('ProductGallery on the server', () => {
  it('draws the first photo and a named group of thumbnails, the first one pressed', () => {
    const out = renderToStaticMarkup(<ProductGallery {...props} product={product(IMAGES)} />);
    expect(out).toContain('src="/media/a.png" alt="Tea"');
    expect(out).toMatch(/<div[^>]*role="group"[^>]*aria-label="Tea"|<div[^>]*aria-label="Tea"[^>]*role="group"/);
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(out.match(/aria-pressed="false"/g)).toHaveLength(2);
    expect(out).toContain('aria-label="Photo 3"');
  });

  it('draws no thumbnails for one photo, and a note for none', () => {
    expect(renderToStaticMarkup(<ProductGallery {...props} product={product(['/media/a.png'])} />)).not.toContain('<button');
    expect(renderToStaticMarkup(<ProductGallery {...props} product={product([])} />)).toContain('No photo');
  });

  it('skips an unsafe photo address', () => {
    const out = renderToStaticMarkup(<ProductGallery {...props} product={product(['javascript:alert(1)', ...IMAGES])} />);
    expect(out).not.toContain('javascript:');
    expect(out.match(/<button/g)).toHaveLength(3);
  });
});

describe('ProductGallery in the browser', () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });
  const mount = (extra: { editor?: boolean } = {}) => act(async () => root.render(<ProductGallery {...props} {...extra} product={product(IMAGES)} />));
  const thumbs = () => [...host.querySelectorAll<HTMLButtonElement>('button')];
  const pressed = () => thumbs().map((b) => b.getAttribute('aria-pressed'));
  const photo = () => host.querySelector('img[alt="Tea"]')!.getAttribute('src');
  const key = (target: HTMLElement, name: string) =>
    act(async () => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    });

  it('shows the photo of the thumbnail that is chosen, and only that thumbnail is pressed', async () => {
    await mount();
    await act(async () => thumbs()[2]!.click());
    expect(photo()).toBe('/media/c.png');
    expect(pressed()).toEqual(['false', 'false', 'true']);
  });

  it('keeps one photo chosen: pressing the chosen thumbnail again does not clear the choice', async () => {
    await mount();
    await act(async () => thumbs()[1]!.click());
    await act(async () => thumbs()[1]!.click());
    expect(photo()).toBe('/media/b.png');
    expect(pressed()).toEqual(['false', 'true', 'false']);
  });

  it('has one tab stop, and the arrow keys, Home and End move between the thumbnails', async () => {
    await mount();
    expect(thumbs().map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    act(() => thumbs()[0]!.focus());
    await key(thumbs()[0]!, 'ArrowRight');
    expect(document.activeElement).toBe(thumbs()[1]);
    await key(thumbs()[1]!, 'End');
    expect(document.activeElement).toBe(thumbs()[2]);
    await key(thumbs()[2]!, 'ArrowLeft');
    expect(document.activeElement).toBe(thumbs()[1]);
    await key(thumbs()[1]!, 'Home');
    expect(document.activeElement).toBe(thumbs()[0]);
  });

  it('is inert in the editor: the choice does not change', async () => {
    await mount({ editor: true });
    await act(async () => thumbs()[2]!.click());
    expect(photo()).toBe('/media/a.png');
    expect(pressed()).toEqual(['true', 'false', 'false']);
  });
});
