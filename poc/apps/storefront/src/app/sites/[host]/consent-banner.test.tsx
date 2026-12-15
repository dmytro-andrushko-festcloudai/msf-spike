import { isValidElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));
const memo = new Map<string, unknown>();
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => unknown, key: string[]) => async () => {
    const k = JSON.stringify(key);
    if (!memo.has(k)) memo.set(k, await fn());
    return memo.get(k);
  },
}));

import { renderToStaticMarkup } from 'react-dom/server';
import { ConsentGate } from '@msf/blocks';
import { getData } from '../../../lib/data';
import SiteLayout from './layout';

const T = 'tenant-a';
const S = 'store-a';
const host = 'store-a.localhost';
const layout = async (forHost = host) => (await SiteLayout({ children: <main>page</main>, params: Promise.resolve({ host: forHost }) as never })) as ReactNode;
const settings = (patch: Parameters<ReturnType<typeof getData>['stores']['updateSettings']>[2]) => getData().stores.updateSettings(T, S, patch);
const publish = () => getData().publish.create(T, S, 'user-a');

function gates(node: ReactNode): { locale: string }[] {
  if (Array.isArray(node)) return node.flatMap(gates);
  if (!isValidElement(node)) return [];
  const props = node.props as { children?: ReactNode; locale?: string };
  return [...(node.type === ConsentGate ? [{ locale: props.locale as string }] : []), ...gates(props.children)];
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  incoming = {};
  memo.clear();
});

describe('the consent banner in the site layout', () => {
  it('is not there for a site without tracking ids', async () => {
    await publish();
    expect(gates(await layout())).toEqual([]);
  });

  it('is not there for a Search Console code alone, which tracks nothing', async () => {
    await settings({ analytics: { searchConsole: 'abcDEF123_-xyz789' } });
    await publish();
    expect(gates(await layout())).toEqual([]);
  });

  it.each([
    ['Google Analytics', { ga4Id: 'G-ABC123XYZ' }],
    ['Tag Manager', { gtmId: 'GTM-ABC1234' }],
    ['Meta Pixel', { metaPixelId: '123456789012345' }],
  ])('is there once the published settings have %s', async (_name, analytics) => {
    await settings({ analytics });
    await publish();
    expect(gates(await layout())).toHaveLength(1);
  });

  it('keeps the page in place around the banner', async () => {
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ' } });
    await publish();
    const html = renderToStaticMarkup((await layout()) as never);
    expect(html.startsWith('<main>page</main>')).toBe(true);
  });

  it('hands the ids to the browser as attributes of a hidden element, never inside a script', async () => {
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ', gtmId: 'GTM-ABC1234', metaPixelId: '123456789012345' } });
    await publish();
    const html = renderToStaticMarkup((await layout()) as never);
    expect(html).toContain('data-msf-analytics');
    expect(html).toContain('data-msf-ga4="G-ABC123XYZ"');
    expect(html).toContain('data-msf-gtm="GTM-ABC1234"');
    expect(html).toContain('data-msf-pixel="123456789012345"');
    expect(html).not.toContain('<script');
  });

  it('has no marker for a site without tracking ids', async () => {
    await publish();
    expect(renderToStaticMarkup((await layout()) as never)).not.toContain('data-msf-analytics');
  });

  it('leaves out an id the unpublished draft holds', async () => {
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ' } });
    await publish();
    await settings({ analytics: { gtmId: 'GTM-ABC1234' } });
    memo.clear();
    const html = renderToStaticMarkup((await layout()) as never);
    expect(html).toContain('data-msf-ga4');
    expect(html).not.toContain('GTM-ABC1234');
  });

  it('does not follow the draft: an id that is not published shows no banner', async () => {
    await publish();
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ' } });
    memo.clear();
    expect(gates(await layout())).toEqual([]);
  });

  it('follows a publication and a rollback', async () => {
    const first = await publish();
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ' } });
    await publish();
    memo.clear();
    expect(gates(await layout())).toHaveLength(1);
    await getData().publish.rollback(T, S, first.id, 'user-a');
    memo.clear();
    expect(gates(await layout())).toEqual([]);
  });

  it('is in the language of the page the proxy read, and the default language otherwise', async () => {
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ' } });
    await getData().locales.add(T, S, { locale: 'pl' });
    await publish();
    const store = await getData().stores.get(T, S);
    const first = store.locales[0]!;
    const other = store.locales.find((l) => l !== first)!;
    expect(other).toBeDefined();
    expect(gates(await layout())[0]!.locale).toBe(first);
    incoming = { 'x-site-locale': other };
    expect(gates(await layout())[0]!.locale).toBe(other);
    incoming = { 'x-site-locale': 'xx' };
    expect(gates(await layout())[0]!.locale).toBe(first);
  });

  it('gives the same page whatever cookie the visitor sends', async () => {
    await settings({ analytics: { ga4Id: 'G-ABC123XYZ' } });
    await publish();
    const without = renderToStaticMarkup((await layout()) as never);
    incoming = { cookie: 'msf_consent=granted' };
    expect(renderToStaticMarkup((await layout()) as never)).toBe(without);
    incoming = { cookie: 'msf_consent=denied' };
    expect(renderToStaticMarkup((await layout()) as never)).toBe(without);
    expect(gates(await layout())).toHaveLength(1);
  });

  it('is never drawn for the settings of another site', async () => {
    const d = getData();
    const other = await d.stores.create(T, { name: 'Other', subdomain: 'other-consent', templateId: 'tpl-fashion' }, 'user-a');
    await d.stores.updateSettings(T, other.id, { analytics: { ga4Id: 'G-OTHER12345' } });
    await d.publish.create(T, other.id, 'user-a');
    await publish();
    expect(gates(await layout())).toEqual([]);
    expect(gates(await layout('other-consent.localhost'))).toHaveLength(1);
  });

  it('is not drawn for an unknown host', async () => {
    expect(gates(await layout('nobody.localhost'))).toEqual([]);
  });

  it('is not drawn when a hand edited state holds an id of a wrong form', async () => {
    await publish();
    vi.spyOn(getData().pages, 'getLiveSettings').mockResolvedValueOnce({ seo: {}, analytics: { ga4Id: '"><script>' } } as never);
    expect(gates(await layout())).toEqual([]);
  });
});
