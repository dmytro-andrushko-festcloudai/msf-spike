// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OptionListField } from './option-list-field';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(next: string[]) => void>>;

const render = (value: string[]) => act(async () => root.render(<OptionListField value={value} onChange={onChange} />));
const inputs = () => [...host.querySelectorAll('input')] as HTMLInputElement[];
const button = (label: string, index = 0) => host.querySelectorAll(`button[aria-label="${label}"]`)[index] as HTMLButtonElement;
const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));

async function type(el: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  onChange = vi.fn();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('OptionListField', () => {
  it('shows one row per option', async () => {
    await render(['Small', 'Large']);
    expect(inputs().map((i) => i.value)).toEqual(['Small', 'Large']);
  });

  it('writes an edited option', async () => {
    await render(['Small', 'Large']);
    await type(inputs()[1]!, 'Huge');
    expect(onChange).toHaveBeenLastCalledWith(['Small', 'Huge']);
  });

  it('adds a blank row without storing it', async () => {
    await render(['Small', 'Large']);
    await click(host.querySelector('button[aria-label="Add option"]')!);
    expect(inputs()).toHaveLength(3);
    expect(onChange).not.toHaveBeenCalled();
    await type(inputs()[2]!, 'Medium');
    expect(onChange).toHaveBeenLastCalledWith(['Small', 'Large', 'Medium']);
  });

  it('removes an option', async () => {
    await render(['A', 'B', 'C']);
    await click(button('Remove option', 1));
    expect(onChange).toHaveBeenLastCalledWith(['A', 'C']);
  });

  it('moves an option up and down', async () => {
    await render(['A', 'B', 'C']);
    await click(button('Move option up', 1));
    expect(onChange).toHaveBeenLastCalledWith(['B', 'A', 'C']);
    await click(button('Move option down', 0));
    expect(inputs().map((i) => i.value)).toEqual(['A', 'B', 'C']);
  });

  it('cannot move the first option up or the last one down', async () => {
    await render(['A', 'B']);
    expect(button('Move option up', 0).disabled).toBe(true);
    expect(button('Move option down', 1).disabled).toBe(true);
  });

  it('explains a duplicate next to the list and does not store it', async () => {
    await render(['A', 'B']);
    await type(inputs()[1]!, 'A');
    expect(host.textContent).toContain('Each option must be different');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('explains that two options are needed and does not store fewer', async () => {
    await render(['A', 'B']);
    await click(button('Remove option', 0));
    expect(host.textContent).toContain('Add at least two options');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('stops offering new rows at the limit', async () => {
    await render(Array.from({ length: 100 }, (_, i) => `Option ${i}`));
    expect(host.querySelector('button[aria-label="Add option"]')).toBeNull();
  });

  it('takes a value that changed elsewhere', async () => {
    await render(['A', 'B']);
    await render(['X', 'Y', 'Z']);
    expect(inputs().map((i) => i.value)).toEqual(['X', 'Y', 'Z']);
  });
});
