// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ItemListField, type ItemFieldSpec } from './item-list-field';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Item = { question: string; answer: string };

const FIELDS: ItemFieldSpec[] = [
  { key: 'question', label: 'Question' },
  { key: 'answer', label: 'Answer', multiline: true },
];
const SCHEMA = z.array(z.strictObject({ question: z.string().min(1, 'Write the question'), answer: z.string().min(1, 'Write the answer') })).min(1, 'Add at least one question');

let host: HTMLElement;
let root: Root;
let onChange: ReturnType<typeof vi.fn<(next: Item[]) => void>>;

const render = (value: Item[]) =>
  act(async () =>
    root.render(<ItemListField value={value} onChange={onChange as never} fields={FIELDS} schema={SCHEMA} itemLabel="Question" addLabel="Add question" max={3} />),
  );
const control = (label: string) => host.querySelector(`[aria-label="${label}"]`) as HTMLInputElement & HTMLTextAreaElement;
const button = (label: string, index = 0) => host.querySelectorAll(`button[aria-label="${label}"]`)[index] as HTMLButtonElement;
const click = (el: Element) => act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));

async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const A = { question: 'Q1', answer: 'A1' };
const B = { question: 'Q2', answer: 'A2' };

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

describe('ItemListField', () => {
  it('shows every field of every item under its own label', async () => {
    await render([A, B]);
    expect(control('Question 1 Question').value).toBe('Q1');
    expect(control('Question 1 Answer').value).toBe('A1');
    expect(control('Question 2 Question').value).toBe('Q2');
    expect(control('Question 2 Answer').tagName).toBe('TEXTAREA');
  });

  it('writes an edited field and keeps the others', async () => {
    await render([A, B]);
    await type(control('Question 2 Answer'), 'Changed');
    expect(onChange).toHaveBeenLastCalledWith([A, { question: 'Q2', answer: 'Changed' }]);
  });

  it('adds an empty item without storing it, and stores it once it is filled in', async () => {
    await render([A]);
    await click(button('Add question'));
    expect(host.querySelectorAll('input')).toHaveLength(2);
    expect(onChange).not.toHaveBeenCalled();
    await type(control('Question 2 Question'), 'Q2');
    expect(host.textContent).toContain('Write the answer');
    expect(onChange).not.toHaveBeenCalled();
    await type(control('Question 2 Answer'), 'A2');
    expect(onChange).toHaveBeenLastCalledWith([A, B]);
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it('removes an item', async () => {
    await render([A, B]);
    await click(button('Remove question', 0));
    expect(onChange).toHaveBeenLastCalledWith([B]);
  });

  it('explains that the last item cannot go and does not store an empty list', async () => {
    await render([A]);
    await click(button('Remove question', 0));
    expect(host.textContent).toContain('Add at least one question');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves an item up and down', async () => {
    await render([A, B]);
    await click(button('Move question up', 1));
    expect(onChange).toHaveBeenLastCalledWith([B, A]);
    expect(button('Move question up', 0).disabled).toBe(true);
    expect(button('Move question down', 1).disabled).toBe(true);
  });

  it('stops offering new items at the limit', async () => {
    await render([A, B, { question: 'Q3', answer: 'A3' }]);
    expect(host.querySelector('button[aria-label="Add question"]')).toBeNull();
  });

  it('takes a value that changed elsewhere', async () => {
    await render([A]);
    await render([B, A]);
    expect(control('Question 1 Question').value).toBe('Q2');
  });
});
