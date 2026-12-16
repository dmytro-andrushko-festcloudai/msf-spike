// @vitest-environment happy-dom
import { act } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stepControl } from '../actions/controls';
import { Input } from './input';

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
const field = () => host.querySelector('input') as HTMLInputElement;
const button = (name: string) => host.querySelector(`button[aria-label="${name}"]`) as HTMLButtonElement;

describe('Input number buttons', () => {
  const visible = () => host.querySelector('input[inputmode], input[type="text"]') as HTMLInputElement;
  const hidden = () => host.querySelector('input[type="number"]') as HTMLInputElement;
  const key = (target: HTMLElement, name: string) =>
    act(async () => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    });

  it('shows a minus and a plus button beside the field once the page is live', async () => {
    await mount(<Input id="q" name="qty" type="number" stepper />);
    expect(host.querySelectorAll('button')).toHaveLength(2);
    expect(button('Decrease')).not.toBeNull();
    expect(button('Increase')).not.toBeNull();
  });

  it('keeps the name, limits and step on the field that is sent', async () => {
    await mount(<Input id="q" name="qty" type="number" min={1} max={9} step={2} required stepper />);
    expect(hidden().name).toBe('qty');
    expect(hidden().getAttribute('min')).toBe('1');
    expect(hidden().getAttribute('max')).toBe('9');
    expect(hidden().getAttribute('step')).toBe('2');
    expect(hidden().required).toBe(true);
    expect(host.querySelectorAll('[name="qty"]')).toHaveLength(1);
  });

  it('names the field in the label, so a click on the text reaches the field and not the first button', async () => {
    await mount(<Input id="q" name="qty" type="number" label="Quantity" stepper />);
    const label = host.querySelector('label')!;
    expect(label.getAttribute('for')).toBe('q-field');
    expect(host.querySelector('#q-field')).not.toBeNull();
  });

  it('shows no buttons without the setting, and none on a field that is not a number', async () => {
    await mount(<Input id="q" name="qty" type="number" />);
    expect(host.querySelector('button')).toBeNull();
    await mount(<Input id="q" name="qty" type="text" stepper />);
    expect(host.querySelector('button')).toBeNull();
  });

  it('steps with the buttons and stays within the limits', async () => {
    await mount(<Input id="q" name="qty" type="number" min={0} max={2} step={1} stepper />);
    for (let i = 0; i < 4; i++) await act(async () => button('Increase').click());
    expect(hidden().value).toBe('2');
    for (let i = 0; i < 4; i++) await act(async () => button('Decrease').click());
    expect(hidden().value).toBe('0');
  });

  it('moves with the arrows, Home and End, and by ten steps with PageUp and PageDown', async () => {
    await mount(<Input id="q" name="qty" type="number" min={0} max={50} step={1} stepper />);
    const field = host.querySelector('#q-field') as HTMLInputElement;
    await key(field, 'ArrowUp');
    expect(hidden().value).toBe('0');
    await key(field, 'ArrowUp');
    await key(field, 'ArrowUp');
    expect(hidden().value).toBe('2');
    await key(field, 'ArrowDown');
    expect(hidden().value).toBe('1');
    await key(field, 'End');
    expect(hidden().value).toBe('50');
    await key(field, 'Home');
    expect(hidden().value).toBe('0');
    await key(field, 'PageUp');
    expect(hidden().value).toBe('10');
    await key(field, 'PageDown');
    expect(hidden().value).toBe('0');
  });

  it('leaves PageUp and PageDown with a modifier to the browser, which uses them for tabs and selection', async () => {
    await mount(<Input id="q" name="qty" type="number" min={0} max={50} step={1} stepper />);
    const field = host.querySelector('#q-field') as HTMLInputElement;
    for (const modifier of ['ctrlKey', 'altKey', 'metaKey', 'shiftKey']) {
      const event = new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true, cancelable: true, [modifier]: true });
      await act(async () => void field.dispatchEvent(event));
      expect(event.defaultPrevented, modifier).toBe(false);
    }
    expect(hidden().value).toBe('');
  });

  it('keeps required after the swap, so an empty required field blocks the form until a value is set', async () => {
    await mount(<form><Input id="q" name="qty" type="number" min={1} max={9} required stepper /></form>);
    const form = host.querySelector('form')!;
    expect(form.checkValidity()).toBe(false);
    await act(async () => button('Increase').click());
    expect(hidden().value).toBe('1');
    expect(form.checkValidity()).toBe(true);
  });

  it('does not go live in the editor: a native field and no buttons', async () => {
    await mount(<Input id="q" name="qty" type="number" stepper editor />);
    expect(host.querySelector('button')).toBeNull();
    expect(host.querySelectorAll('input')).toHaveLength(1);
    expect(host.querySelector('input')!.type).toBe('number');
  });

  it('keeps the value typed into the native field before the swap, and sends the same form data', async () => {
    const html = renderToString(<form><Input id="q" name="qty" type="number" min={1} max={99} stepper /></form>);
    expect(html).not.toContain('<button');
    host.innerHTML = html;
    const native = host.querySelector('input') as HTMLInputElement;
    native.value = '7';
    const before = [...new FormData(host.querySelector('form')!).entries()];
    await act(async () => {
      root = hydrateRoot(host, <form><Input id="q" name="qty" type="number" min={1} max={99} stepper /></form>);
    });
    expect(button('Increase')).not.toBeNull();
    expect([...new FormData(host.querySelector('form')!).entries()]).toEqual(before);
    expect(before).toEqual([['qty', '7']]);
  });

  it('keeps an empty field empty and leaves no name on the visible text field', async () => {
    await mount(<form><Input id="q" name="qty" type="number" stepper /></form>);
    expect([...new FormData(host.querySelector('form')!).entries()]).toEqual([['qty', '']]);
    expect(visible().name).toBe('');
  });

  it('draws text, email and tel as one input with the same attributes', async () => {
    for (const type of ['text', 'email', 'tel']) {
      const props = { id: 'f', name: 'n', type, placeholder: 'P', required: true };
      const server = renderToStaticMarkup(<Input {...props} label="L" />);
      expect(server).toMatch(new RegExp(`<input [^>]*type="${type}"`));
      await mount(<Input {...props} label="L" />);
      const input = host.querySelector('input')!;
      expect(input.getAttribute('name')).toBe('n');
      expect(input.getAttribute('placeholder')).toBe('P');
      expect(input.required).toBe(true);
      expect(host.querySelector('label')!.contains(input)).toBe(true);
    }
  });
});

describe('Input number registry', () => {
  it('is reachable by the block id and by the field id, and forgotten on unmount', async () => {
    await mount(<Input id="q" name="qty" type="number" min={0} max={9} stepper />);
    await act(async () => void stepControl('q', 1));
    await act(async () => void stepControl('q-field', 1));
    expect((host.querySelector('input[type="number"]') as HTMLInputElement).value).toBe('2');
    await act(async () => root.render(null));
    expect(stepControl('q', 1)).toBe(false);
  });
});
