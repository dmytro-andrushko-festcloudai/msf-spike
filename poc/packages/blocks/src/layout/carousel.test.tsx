// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { moveCarousel } from '../actions/carousel-scroll';
import { Text } from '../primitives/text';
import { Carousel } from './carousel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const slides = [1, 2, 3, 4].map((n) => <Text key={n} id={`t${n}`} text={`Slide ${n}`} />);
const html = (props: Record<string, unknown> = {}, editor = false) =>
  renderToStaticMarkup(
    <Carousel id="c" editor={editor} {...props}>
      {slides}
    </Carousel>,
  );

describe('Carousel on the server', () => {
  it('draws every slide in one scrollable track named for screen readers, with no controls (they need script)', () => {
    const out = html();
    for (const n of [1, 2, 3, 4]) expect(out).toContain(`Slide ${n}`);
    expect(out).toMatch(/<div id="c"[^>]*aria-roledescription="carousel"/);
    expect(out).toMatch(/data-carousel-track/);
    expect(out).not.toContain('<button');
  });

  it('lets the keyboard reach the scrollable track', () => {
    expect(html()).toMatch(/<div[^>]*data-carousel-track[^>]*tabindex="0"|<div[^>]*tabindex="0"[^>]*data-carousel-track/);
  });

  it('carries the visible slides as a variable of its style', () => {
    expect(html({ slidesPerView: 2 })).toContain('--msf-slides:2');
  });

  it('draws the slides as visible blocks without scroll snapping in the editor', () => {
    const out = html({}, true);
    expect(out).not.toMatch(/data-carousel-track/);
    for (const n of [1, 2, 3, 4]) expect(out).toContain(`Slide ${n}`);
  });

  it('shows markup in the label as text', () => {
    expect(html({ label: '"><script>alert(1)</script>' })).not.toContain('<script>');
  });
});

describe('Carousel in the browser', () => {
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

  const mount = async (props: Record<string, unknown> = {}, count = 4) => {
    await act(async () =>
      root.render(
        <Carousel id="c" {...props}>
          {Array.from({ length: count }, (_, i) => (
            <Text key={i} id={`t${i}`} text={`Slide ${i + 1}`} />
          ))}
        </Carousel>,
      ),
    );
    const track = host.querySelector('[data-carousel-track]') as HTMLElement;
    // happy-dom has no layout: give the carousel one so that it can tell how many slides are visible.
    for (const child of track.children) Object.defineProperty(child, 'offsetLeft', { value: [...track.children].indexOf(child) * 100, configurable: true });
    return track;
  };

  it('adds arrows and a dot for every position once it is live', async () => {
    await mount({ slidesPerView: 1 });
    expect(host.querySelector('button[aria-label="Previous slide"]')).not.toBeNull();
    expect(host.querySelector('button[aria-label="Next slide"]')).not.toBeNull();
    expect(host.querySelectorAll('button[aria-label^="Go to slide"]')).toHaveLength(4);
  });

  it('leaves out the arrows or the dots when switched off', async () => {
    await mount({ slidesPerView: 1, arrows: false });
    expect(host.querySelector('button[aria-label="Next slide"]')).toBeNull();
    expect(host.querySelectorAll('button[aria-label^="Go to slide"]')).toHaveLength(4);
    await mount({ slidesPerView: 1, dots: false });
    expect(host.querySelector('button[aria-label^="Go to slide"]')).toBeNull();
  });

  it('draws no controls when all slides fit on the screen', async () => {
    await mount({ slidesPerView: 4 });
    expect(host.querySelector('button')).toBeNull();
  });

  it('scrolls to the next slide on the arrow and disables the previous arrow at the start', async () => {
    const track = await mount({ slidesPerView: 1 });
    const calls: number[] = [];
    track.scrollTo = ((options: ScrollToOptions) => calls.push(options.left as number)) as never;
    expect((host.querySelector('button[aria-label="Previous slide"]') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => host.querySelector('button[aria-label="Next slide"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(calls).toEqual([100]);
  });

  it('scrolls to the slide of a dot', async () => {
    const track = await mount({ slidesPerView: 1 });
    const calls: number[] = [];
    track.scrollTo = ((options: ScrollToOptions) => calls.push(options.left as number)) as never;
    await act(async () => host.querySelectorAll('button[aria-label^="Go to slide"]')[2]!.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(calls).toEqual([200]);
  });

  describe('accessibility', () => {
    it('is a carousel for screen readers, and its track is a named group the keyboard can reach', async () => {
      const track = await mount({ slidesPerView: 1, label: 'Our work' });
      expect(host.querySelector('#c')!.getAttribute('aria-roledescription')).toBe('carousel');
      expect(track.getAttribute('role')).toBe('group');
      expect(track.getAttribute('aria-label')).toBe('Our work');
      expect(track.tabIndex).toBe(0);
    });

    it('names the track even when the label is empty', async () => {
      const track = await mount({ slidesPerView: 1, label: '' });
      expect(track.getAttribute('aria-label')).toBe('Slides');
    });

    it('marks only the active dot as current, and every dot has a name', async () => {
      await mount({ slidesPerView: 1 });
      const dots = [...host.querySelectorAll('button[aria-label^="Go to slide"]')];
      expect(dots.map((d) => d.getAttribute('aria-label'))).toEqual(['Go to slide 1', 'Go to slide 2', 'Go to slide 3', 'Go to slide 4']);
      expect(dots.map((d) => d.getAttribute('aria-current'))).toEqual(['true', null, null, null]);
    });

    it('moves the current mark with the scroll position', async () => {
      const track = await mount({ slidesPerView: 1 });
      track.scrollLeft = 200;
      await act(async () => track.dispatchEvent(new Event('scroll')));
      const dots = [...host.querySelectorAll('button[aria-label^="Go to slide"]')];
      expect(dots.map((d) => d.getAttribute('aria-current'))).toEqual([null, null, 'true', null]);
    });

    it('disables the previous arrow at the start and the next arrow at the end, so they cannot be activated', async () => {
      const track = await mount({ slidesPerView: 1 });
      const previous = () => host.querySelector<HTMLButtonElement>('button[aria-label="Previous slide"]')!;
      const next = () => host.querySelector<HTMLButtonElement>('button[aria-label="Next slide"]')!;
      expect([previous().disabled, next().disabled]).toEqual([true, false]);
      track.scrollLeft = 300;
      await act(async () => track.dispatchEvent(new Event('scroll')));
      expect([previous().disabled, next().disabled]).toEqual([false, true]);
    });

    it('moves on `invoke next` and `invoke previous` without any button', async () => {
      const track = await mount({ slidesPerView: 1 });
      const calls: number[] = [];
      track.scrollTo = ((options: ScrollToOptions) => calls.push(options.left as number)) as never;
      track.scrollLeft = 100;
      moveCarousel(host.querySelector('#c'), 'next');
      moveCarousel(host.querySelector('#c'), 'previous');
      expect(calls).toEqual([200, 0]);
    });
  });

  it('copes with one slide and with none', async () => {
    await mount({ slidesPerView: 1 }, 1);
    expect(host.querySelector('button')).toBeNull();
    await mount({ slidesPerView: 1 }, 0);
    expect(host.querySelector('[data-carousel-track]')).not.toBeNull();
  });
});
