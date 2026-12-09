import { beforeEach, describe, expect, it } from 'vitest';
import { signToken, verifyPreviewToken } from '../../../lib/auth';
import { POST } from './route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
  platform: signToken({ sub: 'admin-platform', tenantId: 'platform', role: 'platform' }),
};

async function call(who: keyof typeof tokens | null, body: unknown) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const res = await POST(
    new Request('http://x/api/preview-links', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
  const text = await res.text();
  return { status: res.status, cache: res.headers.get('cache-control'), body: text ? JSON.parse(text) : null };
}

const tokenOf = (url: string) => new URL(url, 'http://x').searchParams.get('pt');

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('POST /api/preview-links', () => {
  it('returns 401 without a session token', async () => {
    expect((await call(null, { storeId: 'store-a', slug: 'home', scope: 'preview' })).status).toBe(401);
  });

  it('returns a relative preview url with a preview token bound to the store and slug', async () => {
    const r = await call('a', { storeId: 'store-a', slug: 'home', scope: 'preview' });
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body.url).toMatch(/^\/_preview\/store-a\/home\?pt=[^&]+$/);
    expect(await verifyPreviewToken(tokenOf(r.body.url), 'preview')).toEqual({ storeId: 'store-a', slug: 'home' });
    await expect(verifyPreviewToken(tokenOf(r.body.url), 'blocks')).rejects.toThrow();
  });

  it('percent-encodes the path segments', async () => {
    const r = await call('a', { storeId: 'store-a', slug: 'a b/c', scope: 'preview' });
    expect(r.status).toBe(200);
    expect(r.body.url.split('?')[0]).toBe('/_preview/store-a/a%20b%2Fc');
  });

  it('returns 403 when the store belongs to another tenant', async () => {
    const r = await call('a', { storeId: 'store-b1', slug: 'home', scope: 'preview' });
    expect(r.status).toBe(403);
    expect(r.body.url).toBeUndefined();
  });

  it('returns 404 for an unknown store', async () => {
    expect((await call('a', { storeId: 'nope', slug: 'home', scope: 'preview' })).status).toBe(404);
    expect((await call('platform', { storeId: 'nope', slug: 'home', scope: 'preview' })).status).toBe(404);
  });

  it('lets the platform role preview any store, templates included', async () => {
    for (const storeId of ['store-a', 'store-b1', 'tpl-fashion']) {
      const r = await call('platform', { storeId, slug: 'home', scope: 'preview' });
      expect(r.status, storeId).toBe(200);
      expect(await verifyPreviewToken(tokenOf(r.body.url), 'preview')).toEqual({ storeId, slug: 'home' });
    }
  });

  it('returns 403 for scope blocks with a tenant token', async () => {
    const r = await call('a', { storeId: 'store-a', slug: 'home', scope: 'blocks' });
    expect(r.status).toBe(403);
  });

  it('returns a blocks url with a wildcard token for the platform role, ignoring storeId and slug', async () => {
    const r = await call('platform', { storeId: 'store-a', slug: 'home', scope: 'blocks' });
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(r.body.url).toMatch(/^\/_blocks\?pt=[^&]+$/);
    expect(await verifyPreviewToken(tokenOf(r.body.url), 'blocks')).toEqual({ storeId: '*', slug: '*' });
  });

  it('returns a live url with a live token bound to the store and slug, valid for five minutes', async () => {
    const r = await call('a', { storeId: 'store-a', slug: 'home', scope: 'live' });
    expect(r.status).toBe(200);
    expect(r.cache).toBe('no-store');
    expect(Object.keys(r.body)).toEqual(['url']);
    expect(r.body.url).toMatch(/^\/_live\/store-a\/home\?pt=[^&]+$/);
    const pt = tokenOf(r.body.url);
    expect(await verifyPreviewToken(pt, 'live')).toEqual({ storeId: 'store-a', slug: 'home' });
    await expect(verifyPreviewToken(pt, 'preview')).rejects.toThrow();
    await expect(verifyPreviewToken(pt, 'blocks')).rejects.toThrow();
    const payload = JSON.parse(Buffer.from(pt!.split('.')[1]!, 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(300);
  });

  it('percent-encodes the live path segments', async () => {
    const r = await call('a', { storeId: 'store-a', slug: 'a b/c', scope: 'live' });
    expect(r.body.url.split('?')[0]).toBe('/_live/store-a/a%20b%2Fc');
  });

  it('applies the preview rules to live: 401, 403 for another tenant, 404 unknown, platform and templates allowed', async () => {
    expect((await call(null, { storeId: 'store-a', slug: 'home', scope: 'live' })).status).toBe(401);
    const other = await call('a', { storeId: 'store-b1', slug: 'home', scope: 'live' });
    expect(other.status).toBe(403);
    expect(other.body.url).toBeUndefined();
    expect((await call('a', { storeId: 'nope', slug: 'home', scope: 'live' })).status).toBe(404);
    expect((await call('platform', { storeId: 'nope', slug: 'home', scope: 'live' })).status).toBe(404);
    for (const storeId of ['store-a', 'store-b1', 'tpl-fashion']) {
      expect((await call('platform', { storeId, slug: 'home', scope: 'live' })).status, storeId).toBe(200);
    }
    expect((await call('a', { storeId: 'tpl-fashion', slug: 'home', scope: 'live' })).status).toBe(
      (await call('a', { storeId: 'tpl-fashion', slug: 'home', scope: 'preview' })).status,
    );
  });

  it('rejects a live request without a slug or store with 400', async () => {
    for (const body of [
      { storeId: 'store-a', scope: 'live' },
      { storeId: 'store-a', slug: '', scope: 'live' },
      { slug: 'home', scope: 'live' },
    ]) {
      expect((await call('a', body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it('rejects an invalid body with 400', async () => {
    for (const body of [
      'not json',
      [],
      { storeId: 'store-a', slug: 'home' },
      { storeId: 'store-a', slug: 'home', scope: 'session' },
      { storeId: '', slug: 'home', scope: 'preview' },
      { storeId: 'store-a', slug: 5, scope: 'preview' },
      { slug: 'home', scope: 'preview' },
    ]) {
      expect((await call('a', body)).status, JSON.stringify(body)).toBe(400);
    }
  });
});
