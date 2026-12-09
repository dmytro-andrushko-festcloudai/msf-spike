import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }));

import { revalidateTag } from 'next/cache';
import { getData } from '../../../lib/data';
import { signToken } from '../../../lib/auth';
import { GET as listStores } from './route';
import { PATCH as patchStore } from './[storeId]/route';
import { GET as history } from './[storeId]/history/route';
import { POST as publish } from './[storeId]/publish/route';
import { GET as diff } from './[storeId]/publish/[versionId]/diff/route';

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
};

async function call(handler: (req: Request, ctx: never) => Promise<Response>, who: keyof typeof tokens | null, params: Record<string, string>, body?: unknown, method = 'GET') {
  const headers: Record<string, string> = {};
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  const req = new Request('http://x/api/test', { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handler(req, { params: Promise.resolve(params) } as never);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

const setSettings = (who: keyof typeof tokens | null, body: unknown, storeId = 'store-b1') => call(patchStore, who, { storeId }, body, 'PATCH');
const seo = (s: Record<string, unknown>) => ({ settings: { seo: s } });
const summary = async (id: string) => (await call(listStores, 'b', {})).body.stores.find((s: { id: string }) => s.id === id).summary;

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocJobs?: unknown }).__pocJobs;
  vi.mocked(revalidateTag).mockClear();
});

describe('PATCH /api/stores/:id { settings }', () => {
  it('sets the fields, marks the draft changed and writes a settings run', async () => {
    const before = await summary('store-b1');
    expect(before.settingsChanged).toBe(false);
    const r = await setSettings('b', seo({ titleTemplate: ' %page_title% | Cafe ', description: 'Coffee' }));
    expect(r.status).toBe(200);
    expect(r.body.settings).toEqual({ seo: { titleTemplate: '%page_title% | Cafe', description: 'Coffee' } });
    const after = await summary('store-b1');
    expect(after.settingsChanged).toBe(true);
    expect(after.draftVersion).not.toBeNull();
    expect(after.updatedAt > before.updatedAt).toBe(true);
    const runs = (await call(history, 'b', { storeId: 'store-b1' })).body.runs.filter((x: { kind: string }) => x.kind === 'settings');
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'done', by: 'user-b', steps: [{ name: 'settings', status: 'done' }] });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it('merges per field and clears with an empty string', async () => {
    await setSettings('b', seo({ titleTemplate: '%page_title% | A', description: 'D' }));
    expect((await setSettings('b', seo({ description: 'E' }))).body.settings.seo).toEqual({ titleTemplate: '%page_title% | A', description: 'E' });
    expect((await setSettings('b', seo({ titleTemplate: '' }))).body.settings.seo).toEqual({ titleTemplate: '', description: 'E' });
  });

  it('is 400 naming the field, and changes nothing', async () => {
    const cases: [unknown, string][] = [
      [seo({ titleTemplate: 'a'.repeat(121) }), 'titleTemplate'],
      [seo({ titleTemplate: '%x%' }), '%x%'],
      [seo({ titleTemplate: '%page_title%%page_title%' }), '%page_title%'],
      [seo({ description: 'a\nb' }), 'description'],
      [seo({ description: 1 }), 'description'],
      [seo({ keywords: 'x' }), 'keywords'],
      [seo({}), 'Nothing to change'],
      [{ settings: { seo: {}, extra: 1 } }, 'extra'],
      [{ settings: 'x' }, 'settings'],
      [{ settings: ['x'] }, 'settings'],
      [{ settings: null }, 'settings'],
    ];
    for (const [body, mention] of cases) {
      const r = await setSettings('b', body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error).toContain(mention);
    }
    expect((await summary('store-b1')).settingsChanged).toBe(false);
    const runs = (await call(history, 'b', { storeId: 'store-b1' })).body.runs;
    expect(runs.filter((x: { kind: string }) => x.kind === 'settings')).toEqual([]);
  });

  it('is changed on its own: 400 with name, serveType, theme or merge', async () => {
    const s = { seo: { description: 'D' } };
    for (const extra of [{ name: 'X' }, { serveType: 'dynamic' }, { theme: { primary: '#111111' } }, { merge: true }]) {
      expect((await setSettings('b', { settings: s, ...extra })).status, JSON.stringify(extra)).toBe(400);
    }
    expect((await summary('store-b1')).settingsChanged).toBe(false);
  });

  it('is 403 for another tenant and for a template, 401 without a token, 404 for an unknown store', async () => {
    expect((await setSettings('a', seo({ description: 'D' }))).status).toBe(403);
    expect((await setSettings('b', seo({ description: 'D' }), 'tpl-business')).status).toBe(403);
    expect((await setSettings(null, seo({ description: 'D' }))).status).toBe(401);
    expect((await setSettings('b', seo({ description: 'D' }), 'nope')).status).toBe(404);
  });
});

describe('publishing settings over the API', () => {
  const post = (body?: unknown) => call(publish, 'b', { storeId: 'store-b1' }, body, 'POST');
  const live = async () => {
    const data = getData();
    const id = (await data.publish.current('tenant-b', 'store-b1'))!;
    return (await data.publish.list('tenant-b', 'store-b1')).find((v) => v.id === id)!;
  };

  it('settings: false keeps the live settings, absent publishes the draft settings', async () => {
    await setSettings('b', seo({ description: 'D' }));
    const kept = await post({ pages: [{ slug: 'home', locale: 'uk' }], settings: false });
    expect(kept.status).toBe(200);
    expect(kept.body.settings.seo.description).toBe('');
    expect((await live()).settings.seo.description).toBe('');
    expect((await summary('store-b1')).settingsChanged).toBe(true);
    const all = await post({});
    expect(all.body.settings.seo.description).toBe('D');
    expect((await summary('store-b1')).settingsChanged).toBe(false);
  });

  it('is 400 for a non-boolean settings and for nothing to publish', async () => {
    expect((await post({ settings: 'no' })).body.error).toBe('Invalid settings');
    expect((await post({ settings: 'no' })).status).toBe(400);
    const r = await post({ pages: [], theme: false, settings: false });
    expect(r.status).toBe(400);
    expect(r.body.error).toBe('Nothing to publish');
  });

  it('the diff endpoint reports settings changed against the live version', async () => {
    const first = await live();
    await setSettings('b', seo({ description: 'D' }));
    const v2 = (await post({})).body;
    expect((await call(diff, 'b', { storeId: 'store-b1', versionId: first.id })).body.settings).toBe('changed');
    expect((await call(diff, 'b', { storeId: 'store-b1', versionId: v2.id })).body.settings).toBe('same');
  });
});
