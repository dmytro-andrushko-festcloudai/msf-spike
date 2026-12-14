import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { themeFromPrimary } from '@msf/data';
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

const theme = (primary: string, over: Record<string, unknown> = {}) => ({ ...themeFromPrimary(primary), ...over });

describe('PATCH /api/stores/:id { theme }', () => {
  it('replaces the theme, marks it changed and writes a theme run', async () => {
    const before = await summary('store-b1');
    expect(before.themeChanged).toBe(false);
    const next = theme('#6f4e37', { fonts: { heading: 'Georgia', body: 'Inter' } });
    const r = await setTheme('b', { theme: next });
    expect(r.status).toBe(200);
    expect(r.body.theme).toEqual(next);
    const after = await summary('store-b1');
    expect(after.themeChanged).toBe(true);
    expect(after.updatedAt > before.updatedAt).toBe(true);
    const runs = (await call(history, 'b', { storeId: 'store-b1' })).body.runs.filter((x: { kind: string }) => x.kind === 'theme');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'done', by: 'user-b', steps: [{ name: 'theme', status: 'done' }] });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('keeps the whole theme as sent: the next GET returns it unchanged', async () => {
    const next = theme('#111111', { colors: { ...themeFromPrimary('#111111').colors, sale: { source: '#e11d48', label: 'Sale' } } });
    await setTheme('b', { theme: next });
    expect((await setTheme('b', { theme: theme('#333333') })).body.theme).toEqual(theme('#333333'));
  });

  it('is 400 with the field and the rule for an invalid theme, and changes nothing', async () => {
    const hex = await setTheme('b', { theme: theme('red;position:fixed') });
    expect(hex.status).toBe(400);
    expect(hex.body.error).toContain('colors.primary.source');
    expect(hex.body.error).toContain('Colour must be #rrggbb');
    const font = await setTheme('b', { theme: theme('#111111', { fonts: { heading: 'Comic Sans', body: 'Inter' } }) });
    expect(font.status).toBe(400);
    expect(font.body.error).toContain('fonts.heading');
    const flat = await setTheme('b', { theme: { primary: '#111111' } });
    expect(flat.status).toBe(400);
    for (const value of ['x', ['#111'], null, 5]) expect((await setTheme('b', { theme: value })).status, String(value)).toBe(400);
    expect((await summary('store-b1')).themeChanged).toBe(false);
    const runs = (await call(history, 'b', { storeId: 'store-b1' })).body.runs;
    expect(runs.filter((x: { kind: string }) => x.kind === 'theme')).toEqual([]);
  });

  it('is 400 with merge, and with a name sent along', async () => {
    const merged = await setTheme('b', { theme: theme('#111111'), merge: true });
    expect(merged.status).toBe(400);
    expect(merged.body.error).toContain('whole theme');
    expect((await setTheme('b', { theme: theme('#111111'), name: 'X' })).status).toBe(400);
    expect((await summary('store-b1')).themeChanged).toBe(false);
  });

  it('is 403 for another tenant and for a template, 401 without a token, 404 for an unknown store', async () => {
    const body = { theme: theme('#111111') };
    expect((await setTheme('a', body)).status).toBe(403);
    expect((await setTheme('b', body, 'tpl-business')).status).toBe(403);
    expect((await setTheme(null, body)).status).toBe(401);
    expect((await setTheme('b', body, 'nope')).status).toBe(404);
  });
});
