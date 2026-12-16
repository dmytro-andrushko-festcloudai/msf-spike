// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderOverlay, SOLID_AFTER } from './header-overlay';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('HeaderOverlay', () => {
  let host: HTMLElement;
  let root: Root;
  let header: HTMLElement;
  let y = 0;
  const frames: FrameRequestCallback[] = [];

  beforeEach(() => {
    y = 0;
    frames.length = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void (frames[id - 1] = () => {}));
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
    host = document.createElement('div');
    host.innerHTML = '<div id="hd" data-site-header="" data-overlay="light"><button data-header-burger="" aria-expanded="false">Menu</button></div>';
    document.body.append(host);
    header = host.querySelector('#hd')!;
    root = createRoot(document.createElement('div'));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  const mount = (solidOnScroll = true) => act(async () => root.render(<HeaderOverlay headerId="hd" solidOnScroll={solidOnScroll} />));
  const scrollTo = (to: number) => {
    y = to;
    window.dispatchEvent(new Event('scroll'));
    for (const cb of frames.splice(0)) cb(0);
  };
  const solid = () => header.getAttribute('data-solid');

  it('is transparent at the top of the page', async () => {
    await mount();
    expect(solid()).toBeNull();
  });

  it('turns solid after a small scroll and transparent again at the top', async () => {
    await mount();
    scrollTo(SOLID_AFTER);
    expect(solid()).toBeNull();
    scrollTo(SOLID_AFTER + 1);
    expect(solid()).toBe('true');
    scrollTo(0);
    expect(solid()).toBeNull();
  });

  it('marks the page as scrolled, for the shadow, after the same small scroll, and not at the top', async () => {
    await mount();
    expect(header.getAttribute('data-scrolled')).toBeNull();
    scrollTo(SOLID_AFTER);
    expect(header.getAttribute('data-scrolled')).toBeNull();
    scrollTo(SOLID_AFTER + 1);
    expect(header.getAttribute('data-scrolled')).toBe('true');
    scrollTo(0);
    expect(header.getAttribute('data-scrolled')).toBeNull();
  });

  it('with "stays transparent" is scrolled but never solid from the scroll, and solid with the menu open', async () => {
    await mount(false);
    scrollTo(400);
    expect(header.getAttribute('data-scrolled')).toBe('true');
    expect(solid()).toBeNull();
    const burger = header.querySelector('button')!;
    await act(async () => burger.setAttribute('aria-expanded', 'true'));
    expect(solid()).toBe('true');
    await act(async () => burger.setAttribute('aria-expanded', 'false'));
    expect(solid()).toBeNull();
  });

  it('is solid at once when the page is opened already scrolled', async () => {
    y = 400;
    await mount();
    expect(solid()).toBe('true');
  });

  it('stays solid while the menu panel is open, and goes back when it closes at the top', async () => {
    await mount();
    const burger = header.querySelector('button')!;
    await act(async () => burger.setAttribute('aria-expanded', 'true'));
    expect(solid()).toBe('true');
    scrollTo(0);
    expect(solid()).toBe('true');
    await act(async () => burger.setAttribute('aria-expanded', 'false'));
    expect(solid()).toBeNull();
  });

  it('leaves the header as it found it when it goes away', async () => {
    y = 400;
    await mount();
    await act(async () => root.unmount());
    expect(solid()).toBeNull();
    root = createRoot(document.createElement('div'));
  });
});
