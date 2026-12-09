import { beforeEach, describe, expect, it } from 'vitest';
import { signToken } from '../../../lib/auth';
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
  it('returns the draft theme of the tenant own store', async () => {
    const r = await read('a', 'store-a');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ theme: expect.any(Object) });
  });
  it('is 401 without a token and 403 for another tenant store', async () => {
    expect((await read(null, 'store-a')).status).toBe(401);
    expect((await read('b', 'store-a')).status).toBe(403);
    expect((await read('a', 'store-b1')).status).toBe(403);
  });
});
