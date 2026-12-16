import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import axe from 'axe-core';
import { afterEach, beforeEach } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Mounts a tree into the document for a test and removes it afterwards. */
export function useHost() {
  const state = { host: undefined as unknown as HTMLElement, root: undefined as unknown as Root };
  beforeEach(() => {
    state.host = document.createElement('div');
    document.body.append(state.host);
    state.root = createRoot(state.host);
  });
  afterEach(async () => {
    await act(async () => state.root.unmount());
    state.host.remove();
  });
  return {
    get host() {
      return state.host;
    },
    render: (node: ReactNode) => act(async () => state.root.render(node)),
  };
}

export const click = (el: Element) => act(async () => (el as HTMLElement).click());

export const press = (el: Element, key: string) =>
  act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true }));
  });

export async function typeInto(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** The accessibility problems axe finds in `host`; colour contrast needs real layout, so it is checked by eye on the screenshots. */
export async function violations(host: HTMLElement): Promise<string[]> {
  const result = await axe.run(host, { rules: { 'color-contrast': { enabled: false } } });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
}
