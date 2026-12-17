// @vitest-environment happy-dom
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PortalHost } from '../popup/portal-host';
import { Select } from './select';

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
  document.getElementById('msf-portal')?.remove();
  vi.restoreAllMocks();
});

const OPTIONS = ['Small', 'Medium', 'Large'];
const mount = (node: React.ReactNode) => act(async () => root.render(<><PortalHost />{node}</>));
const withForm = (props: Record<string, unknown> = {}) => (
  <form>
    <Select id="sel" name="size" label="Size" options={OPTIONS} {...props} />
  </form>
);
const entries = () => [...new FormData(host.querySelector('form')!).entries()];
const trigger = () => host.querySelector('[role="combobox"]') as HTMLElement;
const popup = () => document.querySelector('#msf-portal [role="listbox"]') as HTMLElement | null;
const items = () => [...document.querySelectorAll('#msf-portal [role="option"]')] as HTMLElement[];
const press = (target: Element, key: string, init: KeyboardEventInit = {}) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
  });
const open = async () => {
  await act(async () => trigger().click());
};

describe('Select once the page is live', () => {
  it('is a combobox named by its label, with the name only on the hidden input', async () => {
    await mount(withForm());
    expect(host.querySelector('select')).toBeNull();
    expect(trigger().textContent).toBe('Small');
    const names = (trigger().getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);
    expect(names).toContain('Size');
    expect(host.querySelectorAll('[name]')).toHaveLength(1);
    expect(host.querySelectorAll('button[name]')).toHaveLength(0);
    expect(entries()).toEqual([['size', 'Small']]);
  });

  it('opens the list in the popup host and sends the picked option', async () => {
    await mount(withForm());
    await open();
    expect(popup()).not.toBeNull();
    expect(host.contains(popup())).toBe(false);
    expect(items().map((i) => i.textContent)).toEqual(OPTIONS);
    await act(async () => items()[2]!.click());
    expect(entries()).toEqual([['size', 'Large']]);
    expect(trigger().textContent).toBe('Large');
    await vi.waitFor(() => expect(popup()).toBeNull(), { timeout: 5000 });
  });

  it('starts on a placeholder that cannot be sent, and blocks the form while required', async () => {
    await mount(withForm({ placeholder: 'Choose a size', required: true }));
    expect(trigger().textContent).toBe('Choose a size');
    expect(entries()).toEqual([['size', '']]);
    const form = host.querySelector('form')!;
    expect(form.checkValidity()).toBe(false);
    await open();
    await act(async () => items()[1]!.click());
    expect(form.checkValidity()).toBe(true);
    expect(entries()).toEqual([['size', 'Medium']]);
  });

  it('sends focus to the visible control when the hidden required input is focused', async () => {
    await mount(withForm({ placeholder: 'Choose', required: true }));
    (host.querySelector('input[required]') as HTMLInputElement).focus();
    expect(document.activeElement).toBe(trigger());
  });

  it('keeps the value picked before the swap, and the form data stays the same', async () => {
    host.innerHTML = renderToString(withForm());
    (host.querySelector('select') as HTMLSelectElement).value = 'Large';
    const before = [...new FormData(host.querySelector('form')!).entries()];
    await act(async () => {
      root = hydrateRoot(host, withForm());
    });
    expect(host.querySelector('select')).toBeNull();
    expect(entries()).toEqual(before);
    expect(before).toEqual([['size', 'Large']]);
  });

  it('keeps an unpicked placeholder after the swap', async () => {
    host.innerHTML = renderToString(withForm({ placeholder: 'Choose' }));
    await act(async () => {
      root = hydrateRoot(host, withForm({ placeholder: 'Choose' }));
    });
    expect(trigger().textContent).toBe('Choose');
    expect(entries()).toEqual([['size', '']]);
  });

  it('goes back to where it started when the form is reset', async () => {
    await mount(withForm({ placeholder: 'Choose' }));
    await open();
    await act(async () => items()[0]!.click());
    expect(entries()).toEqual([['size', 'Small']]);
    await act(async () => host.querySelector('form')!.reset());
    expect(entries()).toEqual([['size', '']]);
    expect(trigger().textContent).toBe('Choose');
  });

  it('draws duplicate, empty and prototype-like options once each, without warnings', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    await mount(withForm({ options: ['a', 'a', '', '__proto__', 'constructor', '__proto__'], placeholder: 'Pick' }));
    await open();
    expect(items()).toHaveLength(4);
    await act(async () => items()[2]!.click());
    expect(entries()).toEqual([['size', '__proto__']]);
    await open();
    await act(async () => items()[1]!.click());
    expect(entries()).toEqual([['size', '']]);
    expect(errors).not.toHaveBeenCalled();
  });

  it('shows markup in an option and a very long option as text', async () => {
    const long = 'x'.repeat(5000);
    await mount(withForm({ options: ['<img src=x onerror=alert(1)>', long] }));
    expect(host.querySelector('img')).toBeNull();
    await open();
    expect(document.querySelector('#msf-portal img')).toBeNull();
    expect(items()[0]!.textContent).toBe('<img src=x onerror=alert(1)>');
    await act(async () => items()[1]!.click());
    expect(entries()).toEqual([['size', long]]);
  });

  it('draws a stored block with no options and stays closed', async () => {
    await mount(<form><Select id="sel" name="size" /></form>);
    expect(trigger()).not.toBeNull();
    expect(entries()).toEqual([['size', '']]);
  });

  it('stays native in the editor and opens no list', async () => {
    await mount(withForm({ editor: true }));
    expect(trigger()).toBeNull();
    expect(host.querySelectorAll('label > select[name="size"]')).toHaveLength(1);
  });

  it('writes nothing to storage or cookies', async () => {
    await mount(withForm());
    await open();
    await act(async () => items()[1]!.click());
    expect(document.cookie).toBe('');
    expect(localStorage.length).toBe(0);
  });
});

describe('Select keyboard', () => {
  // Enter and Space open a button through the click the browser makes of them, and Escape, Tab, arrows and type-ahead need real focus handling: those are in e2e/select-field.spec.ts.
  it('opens the list with the down arrow', async () => {
    await mount(withForm());
    trigger().focus();
    await press(trigger(), 'ArrowDown');
    expect(popup()).not.toBeNull();
  });

  it('closes on Tab without choosing, and leaves a modified Tab to the browser', async () => {
    await mount(withForm());
    trigger().focus();
    await open();
    const ctrlTab = new KeyboardEvent('keydown', { key: 'Tab', ctrlKey: true, bubbles: true, cancelable: true });
    await act(async () => items()[1]!.dispatchEvent(ctrlTab));
    expect(ctrlTab.defaultPrevented).toBe(false);
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    await act(async () => items()[1]!.dispatchEvent(tab));
    expect(tab.defaultPrevented).toBe(true);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(entries()).toEqual([['size', 'Small']]);
  });
});
