// @vitest-environment happy-dom
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Checkbox } from './checkbox';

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
});

const mount = (node: React.ReactNode) => act(async () => root.render(node));
const box = () => host.querySelector('[role="checkbox"]') as HTMLElement;
// happy-dom runs the label's own click even after the box's click was cancelled, so a click on the box toggles twice here; the real browser path (box, label text, Space) is covered by the e2e.
const tick = () => act(async () => (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
const entries = () => [...new FormData(host.querySelector('form')!).entries()];
const withForm = (props: Record<string, unknown> = {}) => (
  <form>
    <Checkbox id="c" name="agree" label="I agree" {...props} />
  </form>
);

describe('Checkbox once the page is live', () => {
  it('is a checkbox role named by its text, and only the hidden input has the name', async () => {
    await mount(withForm());
    expect(box().getAttribute('aria-checked')).toBe('false');
    expect(box().getAttribute('name')).toBeNull();
    expect(host.querySelectorAll('[name]')).toHaveLength(1);
    expect(host.querySelector('[name]')!.tagName).toBe('INPUT');
    const named = document.getElementById(box().getAttribute('aria-labelledby')!);
    expect(named?.textContent).toBe('I agree');
  });

  it('sends nothing while empty and the same value as a native box once ticked, and nothing again once cleared', async () => {
    await mount(withForm());
    expect(entries()).toEqual([]);
    await tick();
    expect(box().getAttribute('aria-checked')).toBe('true');
    expect(entries()).toEqual([['agree', 'on']]);
    await tick();
    expect(entries()).toEqual([]);
  });

  it('starts ticked when asked to', async () => {
    await mount(withForm({ defaultChecked: true }));
    expect(entries()).toEqual([['agree', 'on']]);
  });

  it('keeps what was ticked before the swap, and the form data stays the same', async () => {
    host.innerHTML = renderToString(withForm());
    const native = host.querySelector('input') as HTMLInputElement;
    native.checked = true;
    const before = entries();
    await act(async () => {
      root = hydrateRoot(host, withForm());
    });
    expect(box()).not.toBeNull();
    expect(box().getAttribute('aria-checked')).toBe('true');
    expect(entries()).toEqual(before);
    expect(before).toEqual([['agree', 'on']]);
  });

  it('keeps an empty box empty after the swap', async () => {
    host.innerHTML = renderToString(withForm());
    await act(async () => {
      root = hydrateRoot(host, withForm());
    });
    expect(box().getAttribute('aria-checked')).toBe('false');
    expect(entries()).toEqual([]);
  });

  it('blocks the form while required and unticked, and sends focus to the visible box', async () => {
    await mount(withForm({ required: true }));
    const form = host.querySelector('form')!;
    expect(form.checkValidity()).toBe(false);
    (host.querySelector('input[type="checkbox"]') as HTMLInputElement).focus();
    expect(document.activeElement).toBe(box());
    await tick();
    expect(form.checkValidity()).toBe(true);
  });

  it('keeps the link beside the box, outside the label, with the same safety rules', async () => {
    await mount(withForm({ linkLabel: 'Terms', href: 'https://example.com/t', newTab: true }));
    const link = host.querySelector('a')!;
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(host.querySelector('label')!.contains(link)).toBe(false);
    await mount(withForm({ linkLabel: 'Terms', href: 'javascript:alert(1)' }));
    expect(host.querySelector('a')).toBeNull();
  });

  it('stays a native checkbox in the editor', async () => {
    await mount(withForm({ editor: true }));
    expect(box()).toBeNull();
    expect(host.querySelector('input[type="checkbox"][name="agree"]')).not.toBeNull();
  });
});
