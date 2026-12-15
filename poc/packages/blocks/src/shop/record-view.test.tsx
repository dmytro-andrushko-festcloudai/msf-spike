// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { RecordView } from './record-view';
import { readRecent } from './recent';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('RecordView', () => {
  beforeEach(() => window.localStorage.clear());

  it('draws nothing', () => {
    expect(renderToStaticMarkup(<RecordView productId="p1" />)).toBe('');
  });

  it('puts the product among the recent ones once it is live, and again for another product', async () => {
    const host = document.createElement('div');
    const root = createRoot(host);
    await act(async () => root.render(<RecordView productId="p1" />));
    expect(readRecent()).toEqual(['p1']);
    await act(async () => root.render(<RecordView productId="p2" />));
    expect(readRecent()).toEqual(['p2', 'p1']);
    await act(async () => root.unmount());
  });
});
