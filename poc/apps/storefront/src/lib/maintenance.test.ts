import { createMockData, type DataStore } from '@msf/data';
import { beforeEach, describe, expect, it } from 'vitest';
import { liveMaintenance, maintenanceResponse, refuseWhileClosed } from './maintenance';
import { MAINTENANCE_TEXTS } from './maintenance-texts';

const T = 'tenant-a';
let data: DataStore;
beforeEach(() => {
  data = createMockData({});
});

const set = (maintenance: { enabled?: boolean; text?: string }, storeId = 'store-a', tenant = T) =>
  data.stores.updateSettings(tenant, storeId, { maintenance } as never, 'user');
const publish = (storeId = 'store-a', tenant = T) => data.publish.create(tenant, storeId, 'user', { settings: true });
const site = (id = 'store-a') => ({ id, name: 'Shop', locales: ['en'] });

describe('liveMaintenance', () => {
  it('reads the live version only', async () => {
    expect(await liveMaintenance(site(), data)).toBeNull();
    await set({ enabled: true, text: 'Soon' });
    expect(await liveMaintenance(site(), data)).toBeNull();
    await publish();
    expect(await liveMaintenance(site(), data)).toEqual({ text: 'Soon' });
    await set({ enabled: false });
    expect(await liveMaintenance(site(), data)).toEqual({ text: 'Soon' });
  });

  it('gives an empty text when the owner wrote none', async () => {
    await set({ enabled: true });
    await publish();
    expect(await liveMaintenance(site(), data)).toEqual({ text: '' });
  });

  it('is off for a site never published, an unknown site and a site of another owner', async () => {
    const created = await data.stores.create(T, { name: 'N', subdomain: 'fresh', templateId: 'tpl-fashion' }, 'user-a');
    await set({ enabled: true }, created.id);
    expect(await liveMaintenance(site(created.id), data)).toBeNull();
    expect(await liveMaintenance(site('nope'), data)).toBeNull();
    await set({ enabled: true });
    await publish();
    expect(await liveMaintenance(site('store-b1'), data)).toBeNull();
  });

  it('follows a rollback to a version without it', async () => {
    const first = (await data.publish.list(T, 'store-a'))[0]!;
    await set({ enabled: true });
    await publish();
    expect(await liveMaintenance(site(), data)).not.toBeNull();
    await data.publish.rollback(T, 'store-a', first.id, 'user');
    expect(await liveMaintenance(site(), data)).toBeNull();
  });
});

describe('maintenanceResponse', () => {
  const page = async (input: { siteName?: string; locale?: string; text?: string }) => {
    const res = maintenanceResponse({ siteName: 'Shop', locale: 'en', text: '', ...input });
    return { res, html: await res.text() };
  };

  it('is a 503 that no cache keeps, with the retry hint and a policy that lets nothing run', async () => {
    const { res } = await page({});
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('3600');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('cache-tag')).toBeNull();
    expect(res.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  });

  it('writes the text as text', async () => {
    const text = '<script>alert(1)</script>"><img src=x onerror=alert(1)></style>&\'';
    const { html } = await page({ text });
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
    expect(html.match(/<\/style>/g)).toHaveLength(1);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&quot;&gt;&lt;img');
    expect(html.match(/<style>/g)).toHaveLength(1);
  });

  it('writes the site name as text too', async () => {
    const { html } = await page({ siteName: '</title><script>x</script>' });
    expect(html).not.toContain('<script');
    expect(html).toContain('<title>&lt;/title&gt;');
  });

  it('shows the ready text when the message is empty or blank', async () => {
    for (const text of ['', '   ']) expect((await page({ text })).html).toContain(MAINTENANCE_TEXTS.en.defaultText);
    expect((await page({ text: 'Mine' })).html).not.toContain(MAINTENANCE_TEXTS.en.defaultText);
  });

  it('takes the language only from the closed list, and names the heading in it', async () => {
    for (const locale of ['uk', 'pl', 'en'] as const) {
      const { html } = await page({ locale });
      expect(html).toContain(`<html lang="${locale}">`);
      expect(html).toContain(`<h1>${MAINTENANCE_TEXTS[locale].title.replace("'", '&#39;')}</h1>`);
    }
    for (const locale of ['de', '"><script>', '']) {
      const { html } = await page({ locale });
      expect(html).toContain('<html lang="en">');
      expect(html).not.toContain('<script');
    }
  });

  it('keeps the line breaks of the owner and puts the site name before the heading in the title', async () => {
    const { html } = await page({ locale: 'pl', siteName: 'Shop' });
    expect(html).toMatch(/p\{[^}]*white-space:pre-line/);
    expect(html).toContain(`<title>Shop - ${MAINTENANCE_TEXTS.pl.title}</title>`);
    expect((await page({ siteName: ' ' })).html).toContain(`<title>${MAINTENANCE_TEXTS.en.title.replace("'", '&#39;')}</title>`);
  });

  it('has no script, no outside file, no link and no image', async () => {
    const { html } = await page({ text: 'Soon' });
    expect(html).not.toMatch(/<script|<link|<img|<iframe|<form|https?:\/\/|@import|url\(/i);
  });
});

describe('refuseWhileClosed', () => {
  it('lets an open site through', async () => {
    expect(await refuseWhileClosed(site(), 'json', data)).toBeNull();
    expect(await refuseWhileClosed(site(), 'page', data)).toBeNull();
  });

  it('refuses with 503 and a plain sentence in JSON, or with the page', async () => {
    await set({ enabled: true });
    await publish();
    const json = (await refuseWhileClosed(site(), 'json', data))!;
    expect(json.status).toBe(503);
    expect(json.headers.get('retry-after')).toBe('3600');
    expect(json.headers.get('cache-control')).toBe('no-store');
    expect(await json.json()).toEqual({ error: MAINTENANCE_TEXTS.en.refusal });
    const page = (await refuseWhileClosed(site(), 'page', data))!;
    expect(page.status).toBe(503);
    expect(page.headers.get('content-type')).toContain('text/html');
  });
});
