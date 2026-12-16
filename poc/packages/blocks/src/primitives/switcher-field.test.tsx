// @vitest-environment happy-dom
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Switcher } from './switcher';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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
  vi.restoreAllMocks();
});

const mount = (node: React.ReactNode) => act(async () => root.render(node));
const radios = () => [...host.querySelectorAll('[role="radio"]')] as HTMLElement[];
const entries = () => [...new FormData(host.querySelector('form')!).entries()];
const withForm = (props: Record<string, unknown> = {}) => (
  <form>
    <Switcher id="sw" name="size" label="Size" options={['S', 'M', 'L']} {...props} />
  </form>
);
const press = (target: HTMLElement, key: string) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  });

describe('Switcher once the page is live', () => {
  it('is a radio group named by the legend, with one radio per choice and the name only on the hidden inputs', async () => {
    await mount(withForm());
    const group = host.querySelector('[role="radiogroup"]')!;
    expect(document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent).toBe('Size');
    expect(host.querySelector('fieldset')!.getAttribute('aria-labelledby')).toBe(group.getAttribute('aria-labelledby'));
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false']);
    expect(host.querySelectorAll('[name]')).toHaveLength(3);
    expect(host.querySelectorAll('span[name]')).toHaveLength(0);
    expect(entries()).toEqual([]);
  });

  it('sends the chosen option once picked', async () => {
    await mount(withForm());
    await act(async () => radios()[1]!.click());
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    expect(entries()).toEqual([['size', 'M']]);
  });

  it('starts on the default option, or on the first one when required', async () => {
    await mount(withForm({ defaultValue: 'L' }));
    expect(entries()).toEqual([['size', 'L']]);
    await mount(withForm({ required: true, key: 'r' }));
    expect(entries()).toEqual([['size', 'S']]);
  });

  it('moves the choice with the arrow keys', async () => {
    await mount(withForm({ defaultValue: 'S' }));
    radios()[0]!.focus();
    await press(radios()[0]!, 'ArrowRight');
    expect(entries()).toEqual([['size', 'M']]);
    expect(document.activeElement).toBe(radios()[1]);
  });

  it('keeps the choice made before the swap, and the form data stays the same', async () => {
    host.innerHTML = renderToString(withForm());
    (host.querySelectorAll('input[type="radio"]')[2] as HTMLInputElement).checked = true;
    const before = entries();
    await act(async () => {
      root = hydrateRoot(host, withForm());
    });
    expect(radios()).toHaveLength(3);
    expect(entries()).toEqual(before);
    expect(before).toEqual([['size', 'L']]);
  });

  it('keeps an unpicked group absent from the form after the swap', async () => {
    host.innerHTML = renderToString(withForm());
    await act(async () => {
      root = hydrateRoot(host, withForm());
    });
    expect(radios()).toHaveLength(3);
    expect(entries()).toEqual([]);
  });

  it('blocks the form while required and unpicked (a chosen default counts), and sends focus to a visible radio', async () => {
    host.innerHTML = renderToString(withForm({ required: true }));
    (host.querySelector('input[type="radio"]:checked') as HTMLInputElement).checked = false;
    await act(async () => {
      root = hydrateRoot(host, withForm({ required: true }));
    });
    const form = host.querySelector('form')!;
    expect(form.checkValidity()).toBe(false);
    (host.querySelector('input[type="radio"]') as HTMLInputElement).focus();
    expect(radios()).toContain(document.activeElement);
    await act(async () => radios()[2]!.click());
    expect(form.checkValidity()).toBe(true);
  });

  it('draws duplicate, empty and prototype-like options once each, without warnings', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await mount(withForm({ options: ['a', 'a', '', '__proto__', 'constructor', '__proto__'] }));
    expect(radios()).toHaveLength(4);
    await act(async () => radios()[3]!.click());
    expect(entries()).toEqual([['size', 'constructor']]);
    await act(async () => radios()[2]!.click());
    expect(entries()).toEqual([['size', '__proto__']]);
    await act(async () => radios()[1]!.click());
    expect(entries()).toEqual([['size', '']]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('draws both appearances and directions as the same radio group', async () => {
    await mount(withForm({ appearance: 'radio', direction: 'column' }));
    expect(radios()).toHaveLength(3);
  });

  it('stays native in the editor', async () => {
    await mount(withForm({ editor: true }));
    expect(radios()).toHaveLength(0);
    expect(host.querySelectorAll('fieldset > legend')).toHaveLength(1);
    expect(host.querySelectorAll('input[type="radio"][name="size"]')).toHaveLength(3);
  });
});

describe('Switcher radio names', () => {
  it('gives every live radio the text of its option as its accessible name', async () => {
    await mount(withForm({ options: ['Small', 'Medium', 'Large'] }));
    const names = radios().map((r) => {
      const ids = (r.getAttribute('aria-labelledby') ?? '').split(' ').filter(Boolean);
      return ids.map((i) => document.getElementById(i)?.textContent ?? '').join(' ') || r.getAttribute('aria-label') || '';
    });
    expect(names).toEqual(['Small', 'Medium', 'Large']);
  });
});
