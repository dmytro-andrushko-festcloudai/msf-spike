// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Puck, createUsePuck, type Config } from '@puckeditor/core';
import { describe, expect, it } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const usePuck = createUsePuck();

function Probe() {
  const ids = usePuck((s) =>
    s.appState.data.content.map((c) => `${c.type}:${String(c.props.id)}:${Array.isArray(c.props.children) ? c.props.children.length : '-'}`).join(','),
  );
  return <span data-probe>{ids}</span>;
}

describe('the page tree inside the editor', () => {
  it('is readable by a field through createUsePuck, with the content of slots nested in the props', async () => {
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
    const config: Config = {
      components: {
        Box: {
          fields: { children: { type: 'slot' }, probe: { type: 'custom', render: () => <Probe /> } },
          render: ({ children: Children }: { children: () => React.ReactNode }) => <div>{Children()}</div>,
        },
      },
    } as never;
    const data = { content: [{ type: 'Box', props: { id: 'a', children: [{ type: 'Box', props: { id: 'b', children: [] } }] } }], root: { props: {} } };
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<Puck config={config} data={data as never}><Probe /></Puck>));
    // Select the item so that its fields (and the probe) are rendered.
    await act(async () => {
      (host.querySelector('[data-puck-component]') as HTMLElement | null)?.click();
    });
    const text = host.querySelector('[data-probe]')?.textContent;
    expect(text).toBe('Box:a:1');
    await act(async () => root.unmount());
  });
});
