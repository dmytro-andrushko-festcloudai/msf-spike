// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Accordion } from './accordion';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ITEMS = [
  { question: 'First?', answer: 'Yes' },
  { question: 'Second?', answer: 'No' },
  { question: 'Third?', answer: 'Maybe' },
];
const html = (props: Record<string, unknown> = {}) => renderToStaticMarkup(<Accordion id="acc" items={ITEMS} {...props} />);
const buttons = (out: string) => [...out.matchAll(/<button[^>]*>/g)].map((m) => m[0]);
const panels = (out: string) => [...out.matchAll(/<div[^>]*role="region"[^>]*>/g)].map((m) => m[0]);

describe('Accordion on the server', () => {
  it('has every question and answer in the page, whether the panel is open or not', () => {
    const out = html();
    for (const item of ITEMS) {
      expect(out).toContain(item.question);
      expect(out).toContain(item.answer);
    }
    expect(panels(out)).toHaveLength(3);
    expect(panels(out).every((p) => p.includes('hidden=""'))).toBe(true);
    expect(out).not.toContain('until-found');
    expect(out).toMatch(/^(<style[^>]*>.*?<\/style>)?<section id="acc"/);
  });

  it('puts each question button in a heading, tied to its answer region', () => {
    const out = html({ openItem: 1 });
    expect(out.match(/<h3[^>]*><button/g)).toHaveLength(3);
    const open = buttons(out)[0]!;
    const controls = open.match(/aria-controls="([^"]+)"/)![1]!;
    expect(open).toContain('aria-expanded="true"');
    expect(buttons(out)[1]).toContain('aria-expanded="false"');
    const region = panels(out)[0]!;
    expect(region).toContain(`id="${controls}"`);
    expect(region).toContain(`aria-labelledby="${open.match(/id="([^"]+)"/)![1]}"`);
    expect(region).not.toContain('hidden');
  });

  it('opens only the chosen question at the start, and none otherwise', () => {
    expect(buttons(html({ openItem: 2 })).map((b) => b.includes('aria-expanded="true"'))).toEqual([false, true, false]);
    expect(buttons(html()).some((b) => b.includes('aria-expanded="true"'))).toBe(false);
  });

  it('ignores an open question that does not exist', () => {
    for (const openItem of [9, 0, -1, 1.5, Number.NaN]) {
      expect(buttons(html({ openItem })).some((b) => b.includes('aria-expanded="true"'))).toBe(false);
    }
  });

  it('shows markup in the texts as text', () => {
    const out = html({ items: [{ question: '<script>alert(1)</script>', answer: '<img src=x onerror=alert(1)>' }] });
    expect(out).not.toContain('<script>');
    expect(out).not.toContain('<img');
  });

  it('tolerates a missing or empty list and skips broken entries', () => {
    expect(panels(html({ items: undefined }))).toEqual([]);
    expect(panels(html({ items: [] }))).toEqual([]);
    expect(panels(html({ items: [null, { question: 1, answer: 'x' }, ITEMS[0]] }))).toHaveLength(1);
  });

  it('brings a no-script rule that shows the answers, and none in the editor', () => {
    const out = html();
    const css = /<noscript><style>([^<]*)<\/style><\/noscript>/.exec(out)![1]!;
    expect(css).toMatch(/\[data-msf-accordion-panel\]\[data-msf-accordion-panel\]\{display:block!important\}/);
    expect(out.match(/data-msf-accordion-panel/g)!.length).toBe(5);
    const editor = renderToStaticMarkup(<Accordion id="acc" items={ITEMS} editor />);
    expect(editor).not.toContain('<noscript');
    expect(html({ items: [] })).not.toContain('<noscript');
  });

  it('draws the same classes in the editor, without any portal', () => {
    const editor = renderToStaticMarkup(<Accordion id="acc" items={ITEMS} editor />);
    expect(buttons(editor)).toHaveLength(3);
    expect(editor).not.toContain('msf-portal');
    expect(editor.match(/<section[^>]*class="([^"]*)"/)![1]).toBe(html().match(/<section[^>]*class="([^"]*)"/)![1]);
  });
});

describe('Accordion in the browser', () => {
  let host: HTMLElement;
  let root: Root;
  const render = async (props: Record<string, unknown> = {}) => {
    await act(async () => root.render(<Accordion id="acc" items={ITEMS} {...props} />));
  };
  const triggers = () => [...host.querySelectorAll('button')];
  const open = () => triggers().map((b) => b.getAttribute('aria-expanded') === 'true');
  const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
  });

  it('opens one question at a time by default', async () => {
    await render({ openItem: 1 });
    expect(open()).toEqual([true, false, false]);
    await click(triggers()[1]!);
    expect(open()).toEqual([false, true, false]);
  });

  it('keeps several open when asked to', async () => {
    await render({ openItem: 1, allowMultiple: true });
    await click(triggers()[2]!);
    expect(open()).toEqual([true, false, true]);
    await click(triggers()[0]!);
    expect(open()).toEqual([false, false, true]);
  });

  it('moves focus with the arrows (wrapping), Home and End, only from a question button', async () => {
    await render();
    const press = (el: Element, key: string) => act(async () => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
    triggers()[0]!.focus();
    await press(triggers()[0]!, 'ArrowDown');
    expect(document.activeElement).toBe(triggers()[1]);
    await press(triggers()[1]!, 'End');
    expect(document.activeElement).toBe(triggers()[2]);
    await press(triggers()[2]!, 'ArrowDown');
    expect(document.activeElement).toBe(triggers()[0]);
    await press(triggers()[0]!, 'ArrowUp');
    expect(document.activeElement).toBe(triggers()[2]);
    await press(triggers()[2]!, 'Home');
    expect(document.activeElement).toBe(triggers()[0]);
    const other = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    await act(async () => triggers()[0]!.dispatchEvent(other));
    expect(other.defaultPrevented).toBe(false);
    for (const mod of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey']) {
      const combo = new KeyboardEvent('keydown', { key: 'ArrowDown', [mod]: true, bubbles: true, cancelable: true });
      await act(async () => triggers()[0]!.dispatchEvent(combo));
      expect(combo.defaultPrevented).toBe(false);
      expect(document.activeElement).toBe(triggers()[0]);
    }
    const outside = document.createElement('input');
    host.append(outside);
    outside.focus();
    const ev = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    await act(async () => outside.dispatchEvent(ev));
    expect(ev.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(outside);
  });

  it('shows markup in the texts as text after the page is live', async () => {
    await render({ items: [{ question: '<script>alert(1)</script>', answer: '<img src=x onerror=alert(1)>' }] });
    expect(host.querySelector('img')).toBeNull();
    expect(host.querySelector('script')).toBeNull();
  });

  it('follows a changed openItem and a changed list', async () => {
    await render({ openItem: 1 });
    await render({ openItem: 3 });
    expect(open()).toEqual([false, false, true]);
    await render({ openItem: 3, items: [...ITEMS, { question: 'Fourth?', answer: 'Soon' }] });
    expect(triggers()).toHaveLength(4);
    expect(open()).toEqual([false, false, true, false]);
  });
});
