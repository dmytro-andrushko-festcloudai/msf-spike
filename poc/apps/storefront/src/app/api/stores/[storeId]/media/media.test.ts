import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MEDIA_LIMITS, STOCK_MEDIA } from '@msf/data';
import { signToken } from '../../../../../lib/auth';
import { getData } from '../../../../../lib/data';
import { GET as serve } from '../../../../media/[...key]/route';
import { PUT as send } from '../../../media/upload/[token]/route';
import { DELETE as remove } from './[assetId]/route';
import { POST as complete } from './[assetId]/complete/route';
import { GET as list, POST as create } from './route';

const SECRET = 'route-test-secret-sixteen-chars';
const png = (w: number, h: number) =>
  new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, w >> 24, w >> 16, w >> 8, w, h >> 24, h >> 16, h >> 8, h, 8, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 0xae, 0x42, 0x60, 0x82]);
const text = (s: string) => new TextEncoder().encode(s);

const tokens = {
  a: signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' }),
  b: signToken({ sub: 'user-b', tenantId: 'tenant-b', role: 'tenant' }),
  platform: signToken({ sub: 'root', tenantId: 'platform', role: 'platform' }),
};
type Who = keyof typeof tokens | null;
type Handler = (req: Request, ctx: never) => Promise<Response>;

async function call(handler: Handler, who: Who, o: { params?: Record<string, string | string[]>; method?: string; body?: BodyInit | null; json?: unknown; headers?: Record<string, string>; query?: string } = {}) {
  const headers: Record<string, string> = { ...o.headers };
  if (who) headers.authorization = `Bearer ${await tokens[who]}`;
  if (o.json !== undefined) headers['content-type'] = 'application/json';
  const req = new Request(`http://x/test${o.query ?? ''}`, {
    method: o.method ?? (o.json !== undefined ? 'POST' : 'GET'),
    headers,
    body: o.json !== undefined ? JSON.stringify(o.json) : (o.body ?? undefined),
  });
  const res = await handler(req, { params: Promise.resolve(o.params ?? {}) } as never);
  const type = res.headers.get('content-type') ?? '';
  const body = res.status === 204 ? null : type.includes('json') ? await res.json() : new Uint8Array(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, body };
}

let dir: string;
beforeEach(() => {
  const parent = mkdtempSync(join(tmpdir(), 'msf-media-routes-'));
  dir = join(parent, 'media');
  mkdirSync(dir);
  writeFileSync(join(parent, 'secret.txt'), 'top secret');
  vi.stubEnv('MEDIA_DIR', dir);
  vi.stubEnv('MEDIA_SIGNING_SECRET', SECRET);
  delete (globalThis as { __pocData?: unknown }).__pocData;
  delete (globalThis as { __pocMedia?: unknown }).__pocMedia;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const filesOnDisk = (d = dir): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesOnDisk(join(d, e.name)) : e.name === 'assets.json' ? [] : [join(d, e.name)]));

const ticketBody = (file: Uint8Array, over: object = {}) => ({ filename: 'photo.png', mimeType: 'image/png', sizeBytes: file.length, ...over });
const tokenOf = (ticket: { uploadUrl: string }) => ticket.uploadUrl.split('/').pop()!;

async function uploaded(who: Who = 'a', storeId = 'store-a', file = png(40, 30)) {
  const created = await call(create, who, { params: { storeId }, json: ticketBody(file) });
  const ticket = created.body as { assetId: string; uploadUrl: string };
  const put = await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: file, headers: { 'content-type': 'image/png' } });
  const done = await call(complete, who, { params: { storeId, assetId: ticket.assetId }, method: 'POST' });
  return { ticket, put, done };
}

describe('every route asks who is calling', () => {
  it('answers 401 without a token', async () => {
    const params = { storeId: 'store-a', assetId: 'x' };
    expect((await call(create, null, { params, json: ticketBody(png(1, 1)) })).status).toBe(401);
    expect((await call(list, null, { params })).status).toBe(401);
    expect((await call(complete, null, { params, method: 'POST' })).status).toBe(401);
    expect((await call(remove, null, { params, method: 'DELETE' })).status).toBe(401);
    expect(filesOnDisk()).toEqual([]);
  });
});

describe('create an upload', () => {
  it('gives a ticket for a site of the caller', async () => {
    const r = await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(png(1, 1)) });
    expect(r.status).toBe(201);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.body).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'image/png' } });
    expect((r.body as { uploadUrl: string }).uploadUrl).toMatch(/^\/api\/media\/upload\//);
  });

  it('does not know the site of another tenant, however it is named', async () => {
    for (const storeId of ['store-b1', 'store-b2']) {
      expect((await call(create, 'a', { params: { storeId }, json: ticketBody(png(1, 1)) })).status, storeId).toBe(403);
    }
    for (const storeId of ['nope', '../store-a']) {
      expect((await call(create, 'a', { params: { storeId }, json: ticketBody(png(1, 1)) })).status, storeId).toBe(404);
    }
    expect((await call(create, 'b', { params: { storeId: 'store-a' }, json: ticketBody(png(1, 1)) })).status).toBe(403);
    expect((await call(create, 'platform', { params: { storeId: 'store-a' }, json: ticketBody(png(1, 1)) })).status).toBe(403);
    expect((await call(list, 'a', { params: { storeId: 'store-a' } })).body).toEqual({ assets: [] });
  });

  it('refuses a template: it has no library of its own', async () => {
    expect((await call(create, 'platform', { params: { storeId: 'tpl-fashion' }, json: ticketBody(png(1, 1)) })).status).toBe(403);
  });

  it.each([
    ['a GIF', { mimeType: 'image/gif', filename: 'a.gif' }, 'This file type is not supported. Use JPG, PNG, WebP, AVIF or SVG up to 5 MB'],
    ['a file over the limit', { sizeBytes: MEDIA_LIMITS.maxBytes + 1 }, 'This file is too large. Use a file up to 5 MB'],
    ['an empty file', { sizeBytes: 0 }, 'This file is empty'],
  ])('says in plain words why %s cannot be uploaded, next to the file', async (_n, over, message) => {
    const r = await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(png(1, 1), over) });
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ error: message, issues: [{ path: 'file', message }] });
  });

  it.each([{ filename: undefined }, { filename: 5 }, { mimeType: null }, { sizeBytes: '10' }, { filename: '' }])('refuses a body that is not a file description: %j', async (over) => {
    const r = await call(create, 'a', { params: { storeId: 'store-a' }, json: { ...ticketBody(png(1, 1)), ...over } });
    expect(r.status).toBe(400);
  });
});

describe('send the file', () => {
  it('takes the file with the ticket alone and no bearer token, and complete makes it ready', async () => {
    const { put, done } = await uploaded();
    expect(put.status).toBe(204);
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ asset: { status: 'READY', width: 40, height: 30, mimeType: 'image/png' } });
    expect(filesOnDisk()).toHaveLength(1);
  });

  it('answers 413 for a body over the announced size and keeps nothing', async () => {
    const small = png(1, 1);
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(small) })).body as { uploadUrl: string };
    const r = await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: new Uint8Array(small.length + 1), headers: { 'content-type': 'image/png' } });
    expect(r.status).toBe(413);
    expect(r.body).toMatchObject({ error: 'This file is too large. Use a file up to 5 MB' });
    expect(filesOnDisk()).toEqual([]);
  });

  it('answers 413 at once when the announced length is far over the limit, without reading the body', async () => {
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(png(1, 1)) })).body as { uploadUrl: string };
    const r = await call(send, null, {
      params: { token: tokenOf(ticket) },
      method: 'PUT',
      body: new Uint8Array(10),
      headers: { 'content-type': 'image/png', 'content-length': String(MEDIA_LIMITS.maxBytes * 4) },
    });
    expect(r.status).toBe(413);
  });

  it('answers 400 for another content type than the one announced', async () => {
    const file = png(1, 1);
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(file) })).body as { uploadUrl: string };
    const r = await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: file, headers: { 'content-type': 'text/html' } });
    expect(r.status).toBe(400);
    expect(filesOnDisk()).toEqual([]);
  });

  it('answers 410 for a ticket that expired', async () => {
    const file = png(1, 1);
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(file) })).body as { uploadUrl: string };
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
    const r = await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: file, headers: { 'content-type': 'image/png' } });
    expect(r.status).toBe(410);
    expect(filesOnDisk()).toEqual([]);
  });

  it('answers 409 the second time and 403 for a changed or invented ticket', async () => {
    const file = png(1, 1);
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(file) })).body as { uploadUrl: string };
    const put = (token: string) => call(send, null, { params: { token }, method: 'PUT', body: file, headers: { 'content-type': 'image/png' } });
    expect((await put(tokenOf(ticket))).status).toBe(204);
    expect((await put(tokenOf(ticket))).status).toBe(409);
    expect((await put(tokenOf(ticket).slice(0, -3) + 'abc')).status).toBe(403);
    for (const token of ['', 'x', '1.2.3.4', '..%2f..']) expect((await put(token)).status, token).toBe(403);
  });
});

describe('complete', () => {
  it('fails a file that is not an image with its reason, and leaves nothing on disk', async () => {
    const file = text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
    const created = await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(file) });
    const ticket = created.body as { assetId: string; uploadUrl: string };
    await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: file, headers: { 'content-type': 'image/png' } });
    const done = await call(complete, 'a', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'POST' });
    expect(done.status).toBe(422);
    expect(done.body).toMatchObject({ error: 'This file type is not supported. Use JPG, PNG, WebP, AVIF or SVG up to 5 MB', asset: { status: 'FAILED' } });
    expect(filesOnDisk()).toEqual([]);
  });

  it('says 409 before the file was sent', async () => {
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(png(1, 1)) })).body as { assetId: string };
    expect((await call(complete, 'a', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'POST' })).status).toBe(409);
  });
});

describe('another tenant and another site', () => {
  it('cannot complete, list, delete or read the files of this one, with swapped ids included', async () => {
    const { ticket } = await uploaded('a', 'store-a');
    const done = (await call(complete, 'a', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'POST' })).body as { asset: { id: string; storageKey: string } };
    expect((await call(complete, 'b', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'POST' })).status).toBe(403);
    expect((await call(remove, 'b', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'DELETE' })).status).toBe(403);
    expect((await call(list, 'b', { params: { storeId: 'store-a' } })).status).toBe(403);
    expect((await call(complete, 'b', { params: { storeId: 'store-b1', assetId: ticket.assetId }, method: 'POST' })).status).toBe(404);
    expect((await call(remove, 'b', { params: { storeId: 'store-b1', assetId: ticket.assetId }, method: 'DELETE' })).status).toBe(404);
    expect((await call(list, 'b', { params: { storeId: 'store-b1' } })).body).toEqual({ assets: [] });
    expect((await call(remove, 'a', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'DELETE' })).status).toBe(204);
    expect(done.asset.id).toBe(ticket.assetId);
  });

  it('does not let a site of the same tenant act on the files of another site', async () => {
    const { ticket } = await uploaded('b', 'store-b1');
    expect((await call(complete, 'b', { params: { storeId: 'store-b2', assetId: ticket.assetId }, method: 'POST' })).status).toBe(404);
    expect((await call(remove, 'b', { params: { storeId: 'store-b2', assetId: ticket.assetId }, method: 'DELETE' })).status).toBe(404);
    expect((await call(list, 'b', { params: { storeId: 'store-b2' } })).body).toEqual({ assets: [] });
    expect(((await call(list, 'b', { params: { storeId: 'store-b1' } })).body as { assets: unknown[] }).assets).toHaveLength(1);
  });
});

describe('shared stock pictures', () => {
  it('are never in the list of a site, so the server has nothing of them to swap or delete', async () => {
    await uploaded('a', 'store-a');
    const assets = ((await call(list, 'a', { params: { storeId: 'store-a' } })).body as { assets: { url: string }[] }).assets;
    expect(assets.every((a) => a.url.startsWith('/media/'))).toBe(true);
  });

  it('cannot be deleted: a stock id is not a file of the site', async () => {
    for (const assetId of STOCK_MEDIA.map((i) => i.id)) {
      expect((await call(remove, 'a', { params: { storeId: 'store-a', assetId }, method: 'DELETE' })).status).toBe(404);
    }
  });

  it('keep the list of a site private when the tenant or the site is swapped', async () => {
    await uploaded('a', 'store-a');
    expect((await call(list, 'b', { params: { storeId: 'store-a' } })).status).toBe(403);
    expect((await call(list, 'a', { params: { storeId: 'store-b1' } })).status).toBe(403);
    expect((await call(list, 'b', { params: { storeId: 'store-b2' } })).body).toEqual({ assets: [] });
  });
});

describe('the library', () => {
  it('lists finished files with their address, newest first, and filters by name', async () => {
    const first = await uploaded();
    const r = await call(list, 'a', { params: { storeId: 'store-a' } });
    const assets = (r.body as { assets: { id: string; url: string; width: number; originalFilename: string }[] }).assets;
    expect(assets).toHaveLength(1);
    expect(assets[0]).toMatchObject({ id: first.ticket.assetId, url: expect.stringMatching(/^\/media\/tenant-a\/websites\/store-a\/.+\.png$/), width: 40, originalFilename: 'photo.png' });
    expect(((await call(list, 'a', { params: { storeId: 'store-a' }, query: '?query=PHOTO' })).body as { assets: unknown[] }).assets).toHaveLength(1);
    expect(((await call(list, 'a', { params: { storeId: 'store-a' }, query: '?query=zzz' })).body as { assets: unknown[] }).assets).toHaveLength(0);
  });

  it('does not list the paths or checksums the browser has no use for', async () => {
    await uploaded();
    const asset = ((await call(list, 'a', { params: { storeId: 'store-a' } })).body as { assets: object[] }).assets[0]!;
    expect(Object.keys(asset).sort()).toEqual(['alt', 'createdDate', 'height', 'id', 'mimeType', 'originalFilename', 'sizeBytes', 'url', 'width'].filter((k) => k in asset).sort());
    expect(asset).not.toHaveProperty('storageKey');
    expect(asset).not.toHaveProperty('tenantId');
    expect(asset).not.toHaveProperty('checksum');
  });

  it('deletes the file for good', async () => {
    const { ticket } = await uploaded();
    const key = `tenant-a/websites/store-a/${ticket.assetId}.png`;
    expect((await call(serve, null, { params: { key: key.split('/') } })).status).toBe(200);
    expect((await call(remove, 'a', { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'DELETE' })).status).toBe(204);
    expect((await call(serve, null, { params: { key: key.split('/') } })).status).toBe(404);
    expect(filesOnDisk()).toEqual([]);
  });
});

describe('GET /media/<key>', () => {
  it('serves a finished file to anyone, as an image that cannot run, cached for good', async () => {
    const { ticket } = await uploaded();
    const r = await call(serve, null, { params: { key: ['tenant-a', 'websites', 'store-a', `${ticket.assetId}.png`] } });
    expect(r.status).toBe(200);
    expect(r.body).toEqual(png(40, 30));
    expect(Object.fromEntries(['content-type', 'cache-control', 'x-content-type-options', 'content-security-policy', 'content-disposition'].map((h) => [h, r.headers.get(h)]))).toEqual({
      'content-type': 'image/png',
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'content-disposition': 'inline',
    });
  });

  describe('SVG, accepted for now with only these headers as protection', () => {
    const HOSTILE = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" onload="alert(1)"><script>alert(1)</script><foreignObject><iframe src="https://evil.example"/></foreignObject></svg>';
    const uploadSvg = async (text: string, who: Who = 'a') => {
      const file = new TextEncoder().encode(text);
      const created = await call(create, who, { params: { storeId: 'store-a' }, json: ticketBody(file, { filename: 'logo.svg', mimeType: 'image/svg+xml' }) });
      if (created.status !== 200 && created.status !== 201) return { created };
      const ticket = created.body as { assetId: string; uploadUrl: string };
      await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: file, headers: { 'content-type': 'image/svg+xml' } });
      const done = await call(complete, who, { params: { storeId: 'store-a', assetId: ticket.assetId }, method: 'POST' });
      return { created, ticket, done };
    };

    it('is accepted and served only as an image that cannot run, even when it holds a script', async () => {
      const { ticket, done } = await uploadSvg(HOSTILE);
      expect(done!.body).toMatchObject({ asset: { status: 'READY', mimeType: 'image/svg+xml', width: 40, height: 30 } });
      const r = await call(serve, null, { params: { key: ['tenant-a', 'websites', 'store-a', `${ticket!.assetId}.svg`] } });
      expect(r.status).toBe(200);
      expect(Object.fromEntries(['content-type', 'x-content-type-options', 'content-security-policy', 'content-disposition'].map((h) => [h, r.headers.get(h)]))).toEqual({
        'content-type': 'image/svg+xml',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        'content-disposition': 'inline',
      });
    });

    it('is refused by content when the file named .svg is really something else', async () => {
      const { done } = await uploadSvg('<html><script>alert(1)</script></html>');
      expect(done!.status).toBe(422);
      expect(filesOnDisk()).toEqual([]);
    });

    it("keeps tenant isolation: another tenant cannot complete or read the SVG's record", async () => {
      const { ticket } = await uploadSvg(HOSTILE);
      expect((await call(complete, 'b', { params: { storeId: 'store-a', assetId: ticket!.assetId }, method: 'POST' })).status).toBe(403);
      expect((await call(list, 'b', { params: { storeId: 'store-a' } })).status).toBe(403);
    });

    it('drops comments and metadata blocks from the stored file', async () => {
      const { ticket } = await uploadSvg('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><!-- by Someone --><metadata>GPS 50.4,30.5</metadata><path d="M0 0"/></svg>');
      const r = await call(serve, null, { params: { key: ['tenant-a', 'websites', 'store-a', `${ticket!.assetId}.svg`] } });
      const text = new TextDecoder().decode(r.body as Uint8Array);
      expect(text).not.toContain('Someone');
      expect(text).not.toContain('GPS');
      expect(text).toContain('<path d="M0 0"/>');
    });
  });

  it.each([
    [['..', 'secret.txt']],
    [['%2e%2e', 'secret.txt']],
    [['tenant-a', 'websites', 'store-a', '..', '..', '..', 'secret.txt']],
    [['tenant-a', 'websites', 'store-a', 'a.png\u0000.txt']],
    [['', 'etc', 'passwd']],
    [['/etc/passwd']],
    [['assets.json']],
    [[]],
  ])('answers 404 for the key %j and reads nothing outside the folder', async (key) => {
    await uploaded();
    const r = await call(serve, null, { params: { key } });
    expect(r.status).toBe(404);
    expect(existsSync(join(dir, '..', 'secret.txt'))).toBe(true);
  });

  it('answers 404 for a file that is waiting or failed', async () => {
    const file = png(1, 1);
    const ticket = (await call(create, 'a', { params: { storeId: 'store-a' }, json: ticketBody(file) })).body as { assetId: string; uploadUrl: string };
    await call(send, null, { params: { token: tokenOf(ticket) }, method: 'PUT', body: file, headers: { 'content-type': 'image/png' } });
    for (const ext of ['png', 'upload']) {
      expect((await call(serve, null, { params: { key: ['tenant-a', 'websites', 'store-a', `${ticket.assetId}.${ext}`] } })).status).toBe(404);
    }
  });
});

describe('deleting a file that pages show', () => {
  const del = (who: Who, assetId: string, query = '', storeId = 'store-a') => call(remove, who, { params: { storeId, assetId }, method: 'DELETE', query });

  async function usedOnHome(draftOnly = false) {
    const { ticket, done } = await uploaded();
    const asset = (done.body as { asset: { id: string; url: string } }).asset;
    const data = getData();
    const draft = await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    const page = { ...draft.data, content: [...draft.data.content, { type: 'Image', props: { id: 'pic', src: asset.url, mediaId: asset.id, alt: 'x' } }] };
    await data.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', page as never, 'editor', 'user-a');
    if (!draftOnly) await data.publish.create('tenant-a', 'store-a', 'user-a');
    return { ticket, asset, data };
  }

  it('deletes a file no page shows, without asking', async () => {
    const { ticket } = await uploaded();
    expect((await del('a', ticket.assetId)).status).toBe(204);
  });

  it('refuses a file a page shows, says where, and keeps the file', async () => {
    const { asset } = await usedOnHome();
    const r = await del('a', asset.id);
    expect(r.status).toBe(409);
    const body = r.body as { error: string; usedIn: { slug: string; title: string; live: boolean }[] };
    expect(body.error).toBe('This image is used on 1 page. Delete it anyway?');
    expect(body.usedIn).toEqual([expect.objectContaining({ slug: 'home', live: true })]);
    expect(((await call(list, 'a', { params: { storeId: 'store-a' } })).body as { assets: unknown[] }).assets).toHaveLength(1);
  });

  it('counts a page that only has it in the draft, and says it is not live', async () => {
    const { asset } = await usedOnHome(true);
    const body = (await del('a', asset.id)).body as { usedIn: { slug: string; live: boolean }[] };
    expect(body.usedIn).toEqual([expect.objectContaining({ slug: 'home', live: false })]);
  });

  it('deletes it once the person confirms', async () => {
    const { asset } = await usedOnHome();
    expect((await del('a', asset.id, '?confirm=1')).status).toBe(204);
    expect(((await call(list, 'a', { params: { storeId: 'store-a' } })).body as { assets: unknown[] }).assets).toHaveLength(0);
  });

  it('never tells another tenant where a file is used', async () => {
    const { asset } = await usedOnHome();
    const r = await del('b', asset.id);
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toContain('home');
    expect((await del('b', asset.id, '', 'store-b1')).status).toBe(404);
  });
});
