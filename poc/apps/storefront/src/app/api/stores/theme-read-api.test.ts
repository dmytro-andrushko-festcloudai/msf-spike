import { beforeEach, describe, expect, it } from 'vitest';
import { signToken } from '../../../lib/auth';
import { themeFromPrimary } from '@msf/data';
import { getData } from '../../../lib/data';
import { GET } from './[storeId]/theme/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function read(who: keyof typeof tokens | null, storeId: string) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const res = await GET(new Request('http://x/api/test', { headers }), { params: Promise.resolve({ storeId }) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('GET /api/stores/:id/theme', () => {
  it('returns exactly the draft theme of the tenant own store, uncached', async () => {
    await getData().stores.updateTheme('tenant-a', 'store-a', themeFromPrimary('#6f4e37'), 'user-a');
    const expected = themeFromPrimary('#6f4e37');
    const res = await GET(new Request('http://x/api/test', { headers: { authorization: `Bearer ${await tokens.a}` } }), {
      params: Promise.resolve({ storeId: 'store-a' }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(await res.clone().json())).toEqual(['theme']);
    expect(await res.json()).toEqual({ theme: expected });
  });
  it('is 401 without a token and 403 for another tenant store or a template', async () => {
    expect((await read(null, 'store-a')).status).toBe(401);
    expect((await read('b', 'store-a')).status).toBe(403);
    expect((await read('a', 'store-b1')).status).toBe(403);
    expect((await read('a', 'tpl-fashion')).status).toBe(403);
  });
  it('is 404 for an unknown store', async () => {
    expect((await read('a', 'no-such-store')).status).toBe(404);
  });
});
