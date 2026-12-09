import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { signToken } from '../../../lib/auth';
import { GET as listStores } from './route';
import { PATCH as patchStore } from './[storeId]/route';
import { GET as history } from './[storeId]/history/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(handler: (req: Request, ctx: never) => Promise<Response>, who: keyof typeof tokens | null, params: Record<string, string>, body?: unknown) {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', {
    method: body === undefined ? 'GET' : 'PATCH',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const setTheme = (who: keyof typeof tokens | null, body: unknown, storeId = 'store-b1') => call(patchStore, who, { storeId }, body);
const summary = async (id: string) => (await call(listStores, 'b', {})).body.stores.find((s: { id: string }) => s.id === id).summary;

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('PATCH /api/stores/:id { theme }', () => {
  it('replaces the theme, marks it changed and writes a theme run', async () => {
    const before = await summary('store-b1');
    expect(before.themeChanged).toBe(false);
    const r = await setTheme('b', { theme: { primary: '#6f4e37', 'font-body': "system-ui, 'Segoe UI'" } });
    expect(r.status).toBe(200);
    expect(r.body.theme).toEqual({ primary: '#6f4e37', 'font-body': "system-ui, 'Segoe UI'" });
    const after = await summary('store-b1');
    expect(after.themeChanged).toBe(true);
    expect(after.updatedAt > before.updatedAt).toBe(true);
    const runs = (await call(history, 'b', { storeId: 'store-b1' })).body.runs.filter((x: { kind: string }) => x.kind === 'theme');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'done', by: 'user-b', steps: [{ name: 'theme', status: 'done' }] });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('drops the keys that are not sent, unless merge is true', async () => {
    await setTheme('b', { theme: { primary: '#111111', accent: '#222222' } });
    expect((await setTheme('b', { theme: { primary: '#333333' } })).body.theme).toEqual({ primary: '#333333' });
    expect((await setTheme('b', { theme: { accent: '#444444' }, merge: true })).body.theme).toEqual({ primary: '#333333', accent: '#444444' });
  });

  it('is 400 for a bad key, a bad value or too many keys, and changes nothing', async () => {
    const bad = await setTheme('b', { theme: { primary: '#111111', '--x': '#222222' } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toContain('--x');
    for (const value of ['red;position:fixed', 'url(//evil)', '{}', '', 5, null]) {
      const r = await setTheme('b', { theme: { primary: value } });
      expect(r.status, String(value)).toBe(400);
      expect(r.body.error).toContain('primary');
    }
    const many = Object.fromEntries(Array.from({ length: 21 }, (_, i) => [`c${i}`, '#111111']));
    expect((await setTheme('b', { theme: many })).status).toBe(400);
    expect((await setTheme('b', { theme: 'x' })).status).toBe(400);
    expect((await setTheme('b', { theme: ['#111'] })).status).toBe(400);
    expect((await setTheme('b', { theme: {}, merge: 'yes' })).status).toBe(400);
    expect((await setTheme('b', { theme: {}, name: 'X' })).status).toBe(400);
    expect((await summary('store-b1')).themeChanged).toBe(false);
    const runs = (await call(history, 'b', { storeId: 'store-b1' })).body.runs;
    expect(runs.filter((x: { kind: string }) => x.kind === 'theme')).toEqual([]);
  });

  it('is 403 for another tenant and for a template, 401 without a token', async () => {
    expect((await setTheme('a', { theme: { primary: '#111111' } })).status).toBe(403);
    expect((await setTheme('b', { theme: { primary: '#111111' } }, 'tpl-business')).status).toBe(403);
    expect((await setTheme(null, { theme: { primary: '#111111' } })).status).toBe(401);
    expect((await setTheme('b', { theme: { primary: '#111111' } }, 'nope')).status).toBe(404);
  });
});
