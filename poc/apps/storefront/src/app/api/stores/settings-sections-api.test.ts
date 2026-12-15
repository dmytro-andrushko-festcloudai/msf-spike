import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { CURRENCIES, TIME_ZONES } from '@msf/block-schema';
import { signToken } from '../../../lib/auth';
import { getData } from '../../../lib/data';
import { PATCH } from './[storeId]/route';
import { GET as options } from './[storeId]/settings-options/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
  platform: signToken({ sub: 'admin-platform', tenantId: 'platform', role: 'platform' }),
};

async function call(handler: (req: Request, ctx: never) => Promise<Response>, who: keyof typeof tokens | null, storeId: string, opts: { method?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const body = opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body);
  const res = await handler(new Request('http://x/api/test', { method: opts.method ?? 'GET', headers, body }), { params: Promise.resolve({ storeId }) } as never);
  const text = await res.text();
  return { status: res.status, cache: res.headers.get('cache-control'), body: text ? JSON.parse(text) : null };
}

const save = (who: keyof typeof tokens | null, settings: unknown, storeId = 'store-a', extra: Record<string, unknown> = {}) =>
  call(PATCH, who, storeId, { method: 'PATCH', body: { settings, ...extra } });
const draft = async (tenant: string, storeId: string) => (await getData().stores.get(tenant, storeId)).settings;
const DEFAULT = { seo: { titleTemplate: '', description: '' } };

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  vi.mocked(revalidateTag).mockClear();
});

describe('PATCH /api/stores/:id with settings', () => {
  it('saves every new section for the owner and returns the store', async () => {
    const res = await save('a', {
      contact: { email: 'info@example.com', phone: '+380 44 123 45 67' },
      timeZone: 'Europe/Kyiv',
      currency: 'EUR',
      analytics: { ga4Id: 'G-ABC123XYZ0', searchConsole: '<meta name="google-site-verification" content="abcDEF123_-xyz789">' },
      maintenance: { enabled: true, text: 'Back soon' },
    });
    expect(res.status).toBe(200);
    expect(res.body.settings).toMatchObject({
      contact: { email: 'info@example.com', phone: '+380 44 123 45 67' },
      timeZone: 'Europe/Kyiv',
      currency: 'EUR',
      analytics: { ga4Id: 'G-ABC123XYZ0', searchConsole: 'abcDEF123_-xyz789' },
      maintenance: { enabled: true, text: 'Back soon' },
    });
    expect(await draft('tenant-a', 'store-a')).toEqual(res.body.settings);
  });

  it('merges by field and an empty string clears one', async () => {
    await save('a', { contact: { email: 'info@example.com' } });
    const second = await save('a', { contact: { phone: '+380 44 123 45 67' } });
    expect(second.body.settings.contact).toEqual({ email: 'info@example.com', phone: '+380 44 123 45 67' });
    const third = await save('a', { contact: { email: '', phone: '' } });
    expect(third.body.settings).toEqual(DEFAULT);
  });

  it('does not purge the cache and leaves the live version alone', async () => {
    const before = await getData().publish.current('tenant-a', 'store-a');
    const live = (await getData().publish.list('tenant-a', 'store-a')).find((v) => v.id === before)!.settings;
    expect((await save('a', { maintenance: { enabled: true } })).status).toBe(200);
    expect(revalidateTag).not.toHaveBeenCalled();
    expect((await getData().publish.list('tenant-a', 'store-a')).find((v) => v.id === before)!.settings).toEqual(live);
    expect((await getData().pages.getPublished('store-a', 'home', 'uk'))?.settings.maintenance).toBeUndefined();
  });

  it('is refused for another tenant, a template and an unknown site, and changes nothing', async () => {
    const patches = [{ contact: { email: 'x@example.com' } }, { timeZone: 'Europe/Kyiv' }, { currency: 'EUR' }, { analytics: { ga4Id: 'G-ABC123XYZ0' } }, { maintenance: { enabled: true } }];
    for (const patch of patches) {
      expect((await save('b', patch, 'store-a')).status).toBe(403);
      expect((await save('a', patch, 'store-b1')).status).toBe(403);
      expect((await save('a', patch, 'tpl-business')).status).toBe(403);
      expect((await save('a', patch, 'no-such-store')).status).toBe(404);
      expect((await save(null, patch)).status).toBe(401);
    }
    expect(await draft('tenant-a', 'store-a')).toEqual(DEFAULT);
    expect(await draft('tenant-b', 'store-b1')).toEqual(DEFAULT);
  });

  it('takes the site and the tenant from the address and the token, never from the body', async () => {
    const res = await save('a', { contact: { email: 'x@example.com' } }, 'store-a', { storeId: 'store-b1', tenantId: 'tenant-b', website_fcp_id: 'store-b1', tenant_id: 'tenant-b' });
    expect(res.status).toBe(200);
    expect((await draft('tenant-a', 'store-a')).contact).toEqual({ email: 'x@example.com' });
    expect(await draft('tenant-b', 'store-b1')).toEqual(DEFAULT);
    const swapped = await save('a', { contact: { email: 'x@example.com' } }, 'store-b1', { storeId: 'store-a', tenantId: 'tenant-a' });
    expect(swapped.status).toBe(403);
    expect(await draft('tenant-b', 'store-b1')).toEqual(DEFAULT);
  });

  it('names an unknown key and changes nothing', async () => {
    const res = await save('a', { analytics: { hotjarId: '1' } });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('hotjarId');
    const top = await save('a', { tracking: {} });
    expect(top.status).toBe(400);
    expect(top.body.error).toContain('tracking');
    expect(await draft('tenant-a', 'store-a')).toEqual(DEFAULT);
  });

  it('refuses a polluted body, arrays, null and values of the wrong type with 400', async () => {
    const bodies = ['{"settings":{"analytics":{"__proto__":{"x":1}}}}', '{"settings":[]}', '{"settings":null}', '{"settings":{"contact":null}}', '{"settings":{"maintenance":{"enabled":"yes"}}}', '{"settings":{"currency":["EUR"]}}'];
    for (const body of bodies) {
      const res = await call(PATCH, 'a', 'store-a', { method: 'PATCH', body });
      expect(res.status, body).toBe(400);
    }
    expect(await draft('tenant-a', 'store-a')).toEqual(DEFAULT);
  });

  it('says in plain words what is wrong with an ID, a phone or a message', async () => {
    expect((await save('a', { analytics: { gtmId: 'GTM-5k' } })).body.error).toMatch(/^Tag Manager ID looks like GTM-ABC1234/);
    expect((await save('a', { contact: { email: 'nope' } })).body.error).toBe('Contact e-mail: enter an address like name@example.com');
    expect((await save('a', { maintenance: { text: 'a'.repeat(301) } })).body.error).toBe('The message can be up to 300 characters');
  });

  it('refuses a currency change after an order with 409 and the plain sentence', async () => {
    await getData().shop.placeOrder('tenant-b', 'store-b1', { name: 'Ann', phone: '+380501234567', lines: [{ productId: 'gr-1', quantity: 1 }] });
    const res = await save('b', { currency: 'EUR' }, 'store-b1');
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('This site already has orders, so its currency cannot be changed. Create a new site if you need another currency');
    expect(await draft('tenant-b', 'store-b1')).toEqual(DEFAULT);
  });

  it('is not combined with other changes', async () => {
    expect((await save('a', { contact: { email: 'x@example.com' } }, 'store-a', { name: 'New' })).status).toBe(400);
    expect(await draft('tenant-a', 'store-a')).toEqual(DEFAULT);
  });
});

describe('GET /api/stores/:id/settings-options', () => {
  it('lists the closed lists with human labels', async () => {
    const res = await call(options, 'a', 'store-a');
    expect(res.status).toBe(200);
    expect(res.cache).toBe('no-store');
    expect(res.body.timeZones).toHaveLength(TIME_ZONES.length);
    expect(res.body.timeZones).toContainEqual({ value: 'Europe/Kyiv', label: 'Kyiv (Europe)' });
    expect(res.body.timeZones).toContainEqual({ value: 'UTC', label: 'UTC' });
    expect(res.body.currencies.map((c: { value: string }) => c.value)).toEqual([...CURRENCIES]);
    expect(res.body.currencies).toContainEqual({ value: 'EUR', label: 'Euro (EUR)' });
    expect(Object.keys(res.body).sort()).toEqual(['currencies', 'timeZones']);
  });

  it('is for the owner of the site only', async () => {
    expect((await call(options, 'b', 'store-a')).status).toBe(403);
    expect((await call(options, 'a', 'store-b1')).status).toBe(403);
    expect((await call(options, 'a', 'tpl-business')).status).toBe(403);
    expect((await call(options, 'a', 'no-such-store')).status).toBe(404);
    expect((await call(options, null, 'store-a')).status).toBe(401);
  });
});
