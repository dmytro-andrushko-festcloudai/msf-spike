// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PortalHost } from '../popup/portal-host';
import { Checkbox } from './checkbox';
import { Input } from './input';
import { Select } from './select';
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
  document.getElementById('msf-portal')?.remove();
});

const form = () => host.querySelector('form')!;
const entries = () => [...new FormData(form()).entries()];
const reset = () => act(async () => form().reset());
const mount = (children: React.ReactNode) =>
  act(async () =>
    root.render(
      <>
        <PortalHost />
        <form>{children}</form>
      </>,
    ),
  );
const typeInto = (el: HTMLInputElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('a live control after the form is reset', () => {
  it('Checkbox goes back to unticked, or to ticked when it starts ticked', async () => {
    await mount(<Checkbox id="a" name="a" label="A" />);
    await act(async () => (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    expect(entries()).toEqual([['a', 'on']]);
    await reset();
    expect(entries()).toEqual([]);
    expect(host.querySelector('[role="checkbox"]')!.getAttribute('aria-checked')).toBe('false');

    await mount(<Checkbox key="b" id="b" name="b" label="B" defaultChecked />);
    await act(async () => (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    expect(entries()).toEqual([]);
    await reset();
    expect(entries()).toEqual([['b', 'on']]);
    expect(host.querySelector('[role="checkbox"]')!.getAttribute('aria-checked')).toBe('true');
  });

  it('Switcher goes back to its default choice, or to none', async () => {
    await mount(<Switcher id="s" name="s" label="S" options={['x', 'y', 'z']} defaultValue="y" />);
    const radios = () => [...host.querySelectorAll('[role="radio"]')] as HTMLElement[];
    await act(async () => radios()[2]!.click());
    expect(entries()).toEqual([['s', 'z']]);
    await reset();
    expect(entries()).toEqual([['s', 'y']]);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);

    await mount(<Switcher key="t" id="t" name="t" label="T" options={['x', 'y']} />);
    await act(async () => radios()[1]!.click());
    expect(entries()).toEqual([['t', 'y']]);
    await reset();
    expect(entries()).toEqual([]);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false']);
  });

  it('the stepper number field goes back to empty', async () => {
    await mount(<Input id="n" name="n" type="number" min={1} max={9} stepper />);
    await act(async () => (host.querySelector('button[aria-label="Increase"]') as HTMLElement).click());
    await act(async () => (host.querySelector('button[aria-label="Increase"]') as HTMLElement).click());
    expect(entries()).toEqual([['n', '2']]);
    await reset();
    expect(entries()).toEqual([['n', '']]);
    expect((host.querySelector('input[type="text"], input[inputmode]') as HTMLInputElement).value).toBe('');
  });

  it('a text field is a plain input and goes back to empty', async () => {
    await mount(<Input id="e" name="e" type="email" />);
    await typeInto(host.querySelector('input[name="e"]') as HTMLInputElement, 'a@b.co');
    expect(entries()).toEqual([['e', 'a@b.co']]);
    await reset();
    expect(entries()).toEqual([['e', '']]);
  });

  it('Select goes back to its first option, or to the placeholder', async () => {
    await mount(<Select id="p" name="p" options={['a', 'b']} />);
    const pick = async (text: string) => {
      await act(async () => (host.querySelector('[role="combobox"]') as HTMLElement).click());
      await act(async () => ([...document.querySelectorAll('#msf-portal [role="option"]')].find((o) => o.textContent === text) as HTMLElement).click());
    };
    await pick('b');
    expect(entries()).toEqual([['p', 'b']]);
    await reset();
    expect(entries()).toEqual([['p', 'a']]);
    expect(host.querySelector('[role="combobox"]')!.textContent).toBe('a');
  });

  it('stops listening once the control is gone, and a later reset does not touch the unmounted state', async () => {
    await mount(<Checkbox id="a" name="a" label="A" />);
    const f = form();
    await mount(<span />);
    await act(async () => f.reset());
  });
});
