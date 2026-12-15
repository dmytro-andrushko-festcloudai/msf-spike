// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  it('shows a minus and a plus button beside the field once the page is live', async () => {
    await mount(<Input id="q" name="qty" type="number" stepper />);
    expect(host.querySelectorAll('button')).toHaveLength(2);
    expect(button('Decrease')).not.toBeNull();
    expect(button('Increase')).not.toBeNull();
    expect(host.querySelector('button')!.getAttribute('type')).toBe('button');
  });

  it('names the field in the label, so a click on the text reaches the field and not the first button', async () => {
    await mount(<Input id="q" name="qty" type="number" label="Quantity" stepper />);
    const label = host.querySelector('label')!;
    expect(label.getAttribute('for')).toBe(field().id);
    expect(field().id).not.toBe('');
  });

  it('shows no buttons without the setting, and none on a field that is not a number', async () => {
    await mount(<Input id="q" name="qty" type="number" />);
    expect(host.querySelector('button')).toBeNull();
    await mount(<Input id="q" name="qty" type="text" stepper />);
    expect(host.querySelector('button')).toBeNull();
  });

  it('asks the field to step, and tells the page the value changed', async () => {
    await mount(<Input id="q" name="qty" type="number" min={0} max={2} step={1} stepper />);
    const up = vi.fn();
    const down = vi.fn();
    field().stepUp = up;
    field().stepDown = down;
    const onInput = vi.fn();
    host.addEventListener('input', onInput);
    await act(async () => button('Increase').click());
    await act(async () => button('Increase').click());
    await act(async () => button('Decrease').click());
    expect(up).toHaveBeenCalledTimes(2);
    expect(down).toHaveBeenCalledTimes(1);
    expect(onInput).toHaveBeenCalledTimes(3);
  });

  it('does not run in the editor, where nothing is typed into the canvas', async () => {
    await mount(<Input id="q" name="qty" type="number" stepper editor />);
    const up = vi.fn();
    field().stepUp = up;
    await act(async () => button('Increase').click());
    expect(up).not.toHaveBeenCalled();
    expect(field().value).toBe('');
  });
});
