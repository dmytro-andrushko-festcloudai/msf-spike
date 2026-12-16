// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeaderScroll } from './header-scroll';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('HeaderScroll on a header built by hand', () => {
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
    host.innerHTML = '<header id="site-header"><a id="link" href="/">Home</a><button id="trigger" aria-expanded="false">Menu</button><details id="more"><summary>More</summary></details></header><main></main>';
    document.body.append(host);
    header = host.querySelector('header')!;
    root = createRoot(document.createElement('div'));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  const mount = (props: Record<string, unknown> = {}) => act(async () => root.render(<HeaderScroll headerId="site-header" {...props} />));
  const scrollTo = (to: number) => {
    y = to;
    window.dispatchEvent(new Event('scroll'));
    for (const cb of frames.splice(0)) cb(0);
  };
  const hidden = () => header.getAttribute('data-header-hidden');

  it('draws nothing itself', async () => {
    await mount();
    expect(root).toBeDefined();
  });

  it('hides after scrolling down past 10 px and shows when scrolling up', async () => {
    await mount();
    scrollTo(200);
    expect(hidden()).toBe('true');
    scrollTo(150);
    expect(hidden()).toBeNull();
  });

  it('ignores a scroll of 10 px or less: it does not twitch', async () => {
    await mount();
    scrollTo(200);
    scrollTo(150);
    expect(hidden()).toBeNull();
    scrollTo(156);
    expect(hidden()).toBeNull();
    scrollTo(161);
    expect(hidden()).toBe('true');
    scrollTo(157);
    expect(hidden()).toBe('true');
  });

  it('never hides in the top 64 px, and shows again on coming back there', async () => {
    await mount();
    scrollTo(60);
    expect(hidden()).toBeNull();
    scrollTo(300);
    expect(hidden()).toBe('true');
    scrollTo(64);
    expect(hidden()).toBeNull();
  });

  it('listens passively and only through requestAnimationFrame: one frame for a burst of events', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    await mount();
    const call = add.mock.calls.find((c) => c[0] === 'scroll')!;
    expect(call[2]).toMatchObject({ passive: true });
    y = 300;
    for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('scroll'));
    expect(frames).toHaveLength(1);
    frames.splice(0).forEach((cb) => cb(0));
    expect(hidden()).toBe('true');
  });

  it('does not hide while keyboard focus is inside the header, and shows a hidden header when focus enters it', async () => {
    await mount();
    (header.querySelector('#link') as HTMLElement).focus();
    scrollTo(300);
    expect(hidden()).toBeNull();
    (document.activeElement as HTMLElement).blur();
    scrollTo(500);
    expect(hidden()).toBe('true');
    await act(async () => (header.querySelector('#link') as HTMLElement).focus());
    expect(hidden()).toBeNull();
  });

  it('hides although focus stayed on a button after a mouse click: only visible focus counts', async () => {
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
      return selector === ':focus-visible' ? false : matches.call(this, selector);
    });
    await mount();
    (header.querySelector('#trigger') as HTMLElement).focus();
    expect(header.contains(document.activeElement)).toBe(true);
    scrollTo(300);
    expect(hidden()).toBe('true');
  });

  it.each([
    ['an expanded trigger', () => header.querySelector('#trigger')!.setAttribute('aria-expanded', 'true')],
    ['a popup that is open', () => header.querySelector('#trigger')!.setAttribute('data-popup-open', '')],
    ['an open flag', () => header.querySelector('#trigger')!.setAttribute('data-open', '')],
    ['an open details', () => header.querySelector('details')!.setAttribute('open', '')],
  ])('does not hide while there is %s', async (_name, open) => {
    await mount();
    open();
    scrollTo(300);
    expect(hidden()).toBeNull();
  });

  it('hides again after the trigger closes and the page scrolls on', async () => {
    await mount();
    const trigger = header.querySelector('#trigger')!;
    trigger.setAttribute('aria-expanded', 'true');
    scrollTo(300);
    trigger.setAttribute('aria-expanded', 'false');
    scrollTo(400);
    expect(hidden()).toBe('true');
  });

  it('shows the header and removes its listener when it goes away', async () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    await mount();
    scrollTo(300);
    await act(async () => root.unmount());
    expect(hidden()).toBeNull();
    expect(remove.mock.calls.some((c) => c[0] === 'scroll')).toBe(true);
    root = createRoot(document.createElement('div'));
  });

  it('cancels a frame that is still waiting when it goes away', async () => {
    await mount();
    y = 300;
    window.dispatchEvent(new Event('scroll'));
    await act(async () => root.unmount());
    frames.splice(0).forEach((cb) => cb(0));
    expect(hidden()).toBeNull();
    root = createRoot(document.createElement('div'));
  });

  it('does nothing when the header is not on the page', async () => {
    header.id = 'other';
    await mount();
    expect(() => scrollTo(300)).not.toThrow();
  });

  it('never hides in the editor', async () => {
    await mount({ editor: true });
    scrollTo(300);
    expect(hidden()).toBeNull();
  });
});
