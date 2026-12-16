// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let selected: { type?: string; props: Record<string, unknown> } = { props: { id: 'site-header' } };
const dispatched: { data: { props: Record<string, unknown> }; recordHistory?: boolean }[] = [];
vi.mock('@puckeditor/core', () => ({
  createUsePuck: () => (select: (state: unknown) => unknown) =>
    select({ selectedItem: selected, appState: { data: { content: [] }, ui: { viewports: { current: { width: 1280 } } } } }),
  useGetPuck: () => () => ({
    dispatch: (action: (typeof dispatched)[number]) => dispatched.push(action),
    getItemById: () => selected,
    getSelectorForId: () => ({ index: 0, zone: 'root:default-zone' }),
    appState: { data: { content: [] } },
  }),
  AutoField: ({ field }: { field: { type: string; options?: { label: string }[] } }) => <span data-control={field.type}>{field.options?.map((o) => o.label).join('|')}</span>,
}));

import { buildPuckConfig } from '../config';
import { AdaptiveGroup } from './adaptive-field';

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

const panel = async (id: string) => {
  selected = { props: { id } };
  const fields = (buildPuckConfig({ editor: false }).components as unknown as Record<string, { fields: Record<string, never> }>).Stack!.fields;
  await act(async () => root.render(<AdaptiveGroup type="Stack" groupId="properties" fields={fields} />));
  return host;
};

describe('the "When scrolling" field in the panel', () => {
  it('is offered for the site header container, with its plain choices', async () => {
    const view = await panel('site-header');
    expect(view.textContent).toContain('When scrolling');
    const field = view.querySelector('[data-field="headerScroll"]')!;
    await act(async () => field.querySelector<HTMLElement>('button[role="combobox"]')!.click());
    expect([...document.querySelectorAll('[role="option"]')].map((o) => o.textContent)).toEqual(['—', 'Scrolls away', 'Stays at the top', 'Hides on scroll down']);
  });

  it('is not offered for any other container', async () => {
    for (const id of ['hero', 'site-footer']) expect((await panel(id)).textContent, id).not.toContain('When scrolling');
  });
});

describe('the plain fields of the panel write what Puck\'s own fields wrote', () => {
  const mount = async (type: 'Text' | 'Input' | 'Stack', props: Record<string, unknown>) => {
    selected = { type, props: { id: 'b', ...props } };
    dispatched.length = 0;
    const fields = (buildPuckConfig({ editor: false }).components as unknown as Record<string, { fields: Record<string, never> }>)[type]!.fields;
    await act(async () => root.render(<AdaptiveGroup type={type} groupId="properties" fields={fields} />));
  };
  const last = () => dispatched.at(-1)!;

  async function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('writes typed text without a history entry of its own', async () => {
    await mount('Text', { text: 'Hi' });
    const area = host.querySelector<HTMLTextAreaElement>('[data-field="text"] textarea')!;
    expect(area.value).toBe('Hi');
    await type(area, 'Hello');
    expect(last().data.props.text).toBe('Hello');
    expect(last().recordHistory).toBe(false);
  });

  it('writes the value of a chosen option, not its label', async () => {
    await mount('Text', { text: 'Hi', variant: 'body' });
    const field = host.querySelector('[data-field="variant"]')!;
    await act(async () => field.querySelector<HTMLElement>('button[role="combobox"]')!.click());
    const other = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.getAttribute('aria-selected') !== 'true')!;
    await act(async () => other.click());
    expect(['h1', 'h2', 'h3', 'small']).toContain(last().data.props.variant);
    expect(last().recordHistory).toBeUndefined();
  });

  it('writes a number as a number, and clears the field when it is emptied', async () => {
    await mount('Input', { type: 'text', multiline: true, rows: 3, name: 'n', label: 'L' });
    const rows = host.querySelector<HTMLInputElement>('[data-field="rows"] input')!;
    expect(rows.type).toBe('number');
    expect(rows.value).toBe('3');
    await type(rows, '6');
    expect(last().data.props.rows).toBe(6);
    await type(rows, '');
    expect('rows' in last().data.props && last().data.props.rows !== undefined).toBe(false);
  });

  const segments = (key: string) => [...host.querySelectorAll<HTMLElement>(`[data-field="${key}"] [role="group"] button`)];

  it('shows a choice of a few short words as segments and writes the value of the clicked one', async () => {
    await mount('Stack', { as: 'div', direction: 'column', children: [] });
    expect(segments('direction').map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
      ['Side by side', 'false'],
      ['One under another', 'true'],
    ]);
    await act(async () => segments('direction')[0]!.click());
    expect(last().data.props.direction).toBe('row');
  });

  it('gives a choice that may stay unset a first segment to take it back', async () => {
    await mount('Text', { text: 'Hi', align: 'center' });
    expect(segments('align').map((b) => b.textContent)).toEqual(['Default', 'Start', 'Center', 'End']);
    expect(segments('align')[2]!.getAttribute('aria-pressed')).toBe('true');
    await act(async () => segments('align')[0]!.click());
    expect(last().data.props.align).toBeUndefined();
    await act(async () => segments('align')[1]!.click());
    expect(last().data.props.align).toBe('start');
  });

  it('shows a yes or no setting as a switch, named by its label, and writes true or false', async () => {
    await mount('Stack', { as: 'div', direction: 'column', wrap: false, children: [] });
    const toggle = host.querySelector<HTMLElement>('[data-field="wrap"] [role="switch"]')!;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(host.querySelector('[data-field="wrap"] label')!.textContent).toBe('Wrap');
    expect(host.querySelector('[data-field="wrap"] label')!.getAttribute('for')).toBe(host.querySelector('[data-field="wrap"] input')!.id);
    await act(async () => toggle.click());
    expect(last().data.props.wrap).toBe(true);
  });
});
