// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AnalyticsLoader } from './analytics-loader';
import { ConsentGate } from './consent-gate';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Win = {
  dataLayer?: unknown[];
  fbq?: { queue: unknown[][] } & ((...a: unknown[]) => void);
  _fbq?: unknown;
};
const win = window as unknown as Win & { __msfLoaded?: unknown } & Record<string, unknown>;
const GA = 'G-ABC123XYZ';
const GTM = 'GTM-ABC1234';
const PX = '123456789012345';

let host: HTMLElement;
let root: Root;
let marker: HTMLElement | undefined;
let added: HTMLScriptElement[];
let realAppend: typeof document.head.append;

function setMarker(attrs: Record<string, string>) {
  marker?.remove();
  marker = document.createElement('div');
  marker.hidden = true;
  marker.setAttribute('data-msf-analytics', '');
  for (const [k, v] of Object.entries(attrs)) marker.setAttribute(k, v);
  document.body.append(marker);
}
const all = { 'data-msf-ga4': GA, 'data-msf-gtm': GTM, 'data-msf-pixel': PX };
const clear = () => {
  for (const part of document.cookie.split(';')) document.cookie = `${part.split('=')[0]!.trim()}=; Max-Age=0; Path=/`;
};
const mountGate = () => act(async () => root.render(<ConsentGate locale="en" />));
const click = (label: string) =>
  act(async () => (Array.from(host.querySelectorAll('button')).find((b) => b.textContent === label) as HTMLButtonElement).click());
const srcs = () => added.map((s) => s.getAttribute('src'));

beforeEach(() => {
  clear();
  added = [];
  delete win.dataLayer;
  delete win.fbq;
  delete win._fbq;
  delete win.__msfLoaded;
  delete win['ga-disable-G-ABC123XYZ'];
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  realAppend = document.head.append;
  document.head.append = ((...nodes: HTMLScriptElement[]) => void added.push(...nodes)) as never;
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  marker?.remove();
  marker = undefined;
  document.head.append = realAppend;
  clear();
});

describe('loading analytics only after consent', () => {
  it('draws nothing on the server', () => {
    expect(renderToStaticMarkup(<AnalyticsLoader />)).toBe('');
  });

  it.each([
    ['no choice yet', undefined],
    ['Decline', 'denied'],
    ['an unknown value', 'maybe'],
  ])('loads nothing and creates no globals with %s', async (_n, value) => {
    setMarker(all);
    if (value) document.cookie = `msf_consent=${value}; Path=/`;
    await mountGate();
    expect(added).toEqual([]);
    expect(win.dataLayer).toBeUndefined();
    expect(win.fbq).toBeUndefined();
  });

  it('does not load on the banner alone: the stored cookie is the only thing it trusts', async () => {
    setMarker(all);
    await mountGate();
    await click('Decline');
    expect(added).toEqual([]);
  });

  it('loads Google Analytics after Accept, with advertising signals off', async () => {
    setMarker({ 'data-msf-ga4': GA });
    await mountGate();
    await click('Accept');
    expect(srcs()).toEqual([`https://www.googletagmanager.com/gtag/js?id=${GA}`]);
    expect(added[0]!.async).toBe(true);
    const layer = (win.dataLayer as unknown[]).map((a) => Array.from(a as ArrayLike<unknown>));
    expect(layer).toContainEqual(['config', GA, { allow_google_signals: false, allow_ad_personalization_signals: false }]);
  });

  it('loads Tag Manager after Accept', async () => {
    setMarker({ 'data-msf-gtm': GTM });
    await mountGate();
    await click('Accept');
    expect(srcs()).toEqual([`https://www.googletagmanager.com/gtm.js?id=${GTM}`]);
    expect(win.dataLayer).toContainEqual(expect.objectContaining({ event: 'gtm.js' }));
  });

  it('loads Meta Pixel after Accept, with init and PageView and nothing about the buyer', async () => {
    setMarker({ 'data-msf-pixel': PX });
    await mountGate();
    await click('Accept');
    expect(srcs()).toEqual(['https://connect.facebook.net/en_US/fbevents.js']);
    expect(win.fbq!.queue.map((a) => Array.from(a))).toEqual([
      ['init', PX],
      ['track', 'PageView'],
    ]);
    expect(win._fbq).toBe(win.fbq);
  });

  it('loads on a page where the visitor accepted earlier', async () => {
    setMarker(all);
    document.cookie = 'msf_consent=granted; Path=/';
    await mountGate();
    expect(srcs()).toHaveLength(3);
  });

  it('adds nothing a second time', async () => {
    setMarker(all);
    await mountGate();
    await click('Accept');
    await click('Cookie settings');
    await click('Accept');
    window.dispatchEvent(new Event('focus'));
    expect(srcs()).toHaveLength(3);
  });

  it('stops after Decline that follows Accept: nothing more is added', async () => {
    setMarker({ 'data-msf-ga4': GA });
    await mountGate();
    await click('Accept');
    await click('Cookie settings');
    await click('Decline');
    expect(win[`ga-disable-${GA}`]).toBe(true);
    expect(srcs()).toHaveLength(1);
    await act(async () => root.unmount());
    document.head.append = ((...n: HTMLScriptElement[]) => void added.push(...n)) as never;
    root = createRoot(host);
    added.length = 0;
    delete win.dataLayer;
    delete win.__msfLoaded;
    await mountGate();
    expect(added).toEqual([]);
  });

  it('follows a change made in another tab when the page gets attention again', async () => {
    setMarker({ 'data-msf-ga4': GA });
    await mountGate();
    document.cookie = 'msf_consent=granted; Path=/';
    await act(async () => void window.dispatchEvent(new Event('focus')));
    expect(srcs()).toHaveLength(1);
  });

  it('does not load when the cookie is gone, even if the banner state said granted', async () => {
    setMarker({ 'data-msf-ga4': GA });
    document.cookie = 'msf_consent=granted; Path=/';
    await mountGate();
    added.length = 0;
    delete win.dataLayer;
    await act(async () => root.unmount());
    clear();
    root = createRoot(host);
    await mountGate();
    expect(added).toEqual([]);
  });

  it('ignores an id of a wrong form and loads nothing for it', async () => {
    setMarker({
      'data-msf-ga4': 'G-abc"><script>',
      'data-msf-gtm': 'GTM-1',
      'data-msf-pixel': '12 3',
    });
    document.cookie = 'msf_consent=granted; Path=/';
    await mountGate();
    expect(added).toEqual([]);
    expect(win.dataLayer).toBeUndefined();
    expect(win.fbq).toBeUndefined();
  });

  it('loads nothing on a page without ids', async () => {
    document.cookie = 'msf_consent=granted; Path=/';
    await mountGate();
    expect(added).toEqual([]);
  });

  it('puts no inline script in the page: every element it adds has an address and no text', async () => {
    setMarker(all);
    document.cookie = 'msf_consent=granted; Path=/';
    await mountGate();
    expect(added.every((s) => s.src !== '' && s.textContent === '')).toBe(true);
    expect(document.querySelectorAll('script:not([src])')).toHaveLength(0);
  });
});
