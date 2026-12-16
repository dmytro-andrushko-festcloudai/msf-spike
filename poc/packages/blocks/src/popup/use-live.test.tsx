// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { hydrateRoot } from 'react-dom/client';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useLive } from './use-live';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  return <span data-live={String(useLive())} />;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useLive', () => {
  it('is false on the server', () => {
    expect(renderToStaticMarkup(<Probe />)).toContain('data-live="false"');
  });

  it('is false in the first hydrated frame without a mismatch, and true after it', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const host = document.createElement('div');
    host.innerHTML = renderToString(<Probe />);
    document.body.append(host);
    expect(host.innerHTML).toContain('data-live="false"');
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(host, <Probe />);
    });
    expect(host.innerHTML).toContain('data-live="true"');
    expect(errors).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });

  it('is true when rendered on the client only', async () => {
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<Probe />));
    expect(host.innerHTML).toContain('data-live="true"');
    await act(async () => root.unmount());
  });
});
