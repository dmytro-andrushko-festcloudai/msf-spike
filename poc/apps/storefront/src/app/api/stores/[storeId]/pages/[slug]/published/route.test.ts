import { describe, expect, it } from 'vitest';
import { signToken } from '../../../../../../../lib/auth';
import { getData } from '../../../../../../../lib/data';
import { GET } from './route';

const call = async (storeId: string, slug: string, tenantId: string) => {
  const token = await signToken({ sub: 'u', tenantId, role: 'tenant' });
  const req = new Request(`http://localhost/api/stores/${storeId}/pages/${slug}/published`, {
    headers: { authorization: `Bearer ${token}` },
  });
  return GET(req, { params: Promise.resolve({ storeId, slug }) });
};

describe('GET published page', () => {
  it('returns the data and theme the public site renders', async () => {
    const res = await call('store-a', 'home', 'tenant-a');
    expect(res.status).toBe(200);
    const published = await getData().pages.getPublished('store-a', 'home', 'uk');
    expect(await res.json()).toEqual({ data: published!.data, theme: published!.theme });
  });

  it('refuses another tenant', async () => {
    expect((await call('store-a', 'home', 'tenant-b')).status).toBe(403);
  });

  it('answers 404 for a page that is not published', async () => {
    expect((await call('store-a', 'nope', 'tenant-a')).status).toBe(404);
  });

  it('requires a token', async () => {
    const req = new Request('http://localhost/api/stores/store-a/pages/home/published');
    expect((await GET(req, { params: Promise.resolve({ storeId: 'store-a', slug: 'home' }) })).status).toBe(401);
  });
});
