// @vitest-environment happy-dom
import { createContext, use, type ReactNode } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Puck } from '@puckeditor/core';
import { Render } from '@puckeditor/core/rsc';
import { buildPuckConfig } from '../index';

const NameContext = createContext('none');

const NAMES = ['Mug', 'Teapot', 'Kettle'];

function withRepeater() {
  const config = buildPuckConfig() as { components: Record<string, unknown> };
  config.components.Repeater = {
    fields: { children: { type: 'slot' } },
    render: ({ children: Slot }: { children: (props?: object) => ReactNode }) => (
      <div data-repeater>
        {NAMES.map((name) => (
          <NameContext key={name} value={name}>
            <Slot />
          </NameContext>
        ))}
      </div>
    ),
  };
  config.components.NameProbe = {
    fields: {},
    render: () => <NameProbe />,
  };
  return config;
}

function NameProbe() {
  return <b data-probe>{use(NameContext)}</b>;
}

const data = {
  root: { props: {} },
  content: [
    {
      type: 'Repeater',
      props: { id: 'repeater-1', children: [{ type: 'NameProbe', props: { id: 'probe-1' } }] },
    },
  ],
};

describe('slot repeat', () => {
  it('renders a slot once per provider on the server', () => {
    const html = renderToStaticMarkup(<Render config={withRepeater() as never} data={data as never} />);
    const names = [...html.matchAll(/<b data-probe="true">([^<]*)<\/b>/g)].map((m) => m[1]);
    expect(names).toEqual(NAMES);
  });

  it('renders a slot repeatedly in the editor', async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<Puck config={withRepeater() as never} data={data as never} iframe={{ enabled: false }} />);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    const probes = [...host.querySelectorAll('[data-probe]')];
    expect(probes.map((p) => p.textContent)).toEqual(NAMES);

    // Puck has no read-only copy of a slot: every repetition is a full drop zone with the same ids, and only one
    // of them (the last registered) is draggable.
    const zones = host.querySelectorAll('[data-puck-dropzone="repeater-1:children"]');
    expect(zones).toHaveLength(NAMES.length);
    const items = [...host.querySelectorAll('[data-puck-component="probe-1"]')];
    expect(items).toHaveLength(NAMES.length);
    expect(items.filter((i) => i.getAttribute('role') === 'button')).toHaveLength(1);
    await act(async () => root.unmount());
  });
});
