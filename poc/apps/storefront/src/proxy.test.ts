import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signPreviewToken } from './lib/auth';
import { proxy } from './proxy';

beforeEach(() => vi.stubEnv('META4_ORIGIN', 'http://127.0.0.1:3101,https://meta4.example'));
afterEach(() => vi.unstubAllEnvs());

const run = (path: string, host = 'store-a.localhost:3100') =>
  proxy(new NextRequest(`http://localhost:3100${path}`, { headers: { host } }));

const ALLOWED = 'frame-ancestors http://127.0.0.1:3101 https://meta4.example';
const NONE = "frame-ancestors 'none'";

describe('frame-ancestors', () => {
  it('lets Meta4 frame /_editor, /_preview and /_blocks', async () => {
    const pt = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
    for (const path of ['/_editor/store-a/home', `/_preview/store-a/home?pt=${pt}`, '/_blocks', '/_blocks/Banner']) {
      expect((await run(path)).headers.get('content-security-policy'), path).toBe(ALLOWED);
    }
  });

  it('reads META4_ORIGIN per request', async () => {
    vi.stubEnv('META4_ORIGIN', 'https://other.example');
    expect((await run('/_editor/store-a/home')).headers.get('content-security-policy')).toBe(
      'frame-ancestors https://other.example',
    );
  });

  it('forbids framing everything else, unknown hosts included', async () => {
    for (const path of ['/', '/catalog', '/sitemap.xml', '/robots.txt', '/api/stores', '/_next/static/x.js', '/_editorx']) {
      expect((await run(path)).headers.get('content-security-policy'), path).toBe(NONE);
    }
    expect((await run('/', 'bad_host')).headers.get('content-security-policy')).toBe(NONE);
  });

  it('adds nosniff and no-referrer to every response', async () => {
    for (const path of ['/', '/api/stores', '/_editor/store-a/home', '/_preview/store-a/home']) {
      const res = await run(path);
      expect(res.headers.get('x-content-type-options'), path).toBe('nosniff');
      expect(res.headers.get('referrer-policy'), path).toBe('no-referrer');
    }
  });
});

describe('host rewrite is unchanged', () => {
  it('rewrites site paths to /sites/<host> and passes reserved paths through', async () => {
    expect((await run('/')).headers.get('x-middleware-rewrite')).toBe('http://localhost:3100/sites/store-a.localhost');
    expect((await run('/catalog')).headers.get('x-middleware-rewrite')).toBe(
      'http://localhost:3100/sites/store-a.localhost/catalog',
    );
    const blocks = await signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' });
    for (const path of [
      '/api/stores',
      '/_next/static/x.js',
      '/_editor/store-a/home',
      '/_editor',
      `/_blocks/Banner?pt=${blocks}`,
      '/block-previews/Banner.png',
      '/favicon.ico',
    ]) {
      const res = await run(path);
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
    }
    expect((await run('/', 'bad_host')).status).toBe(404);
  });
});

describe('/_preview gate', () => {
  const preview = (storeId: string, slug: string, ttl?: number) =>
    signPreviewToken({ storeId, slug, scope: 'preview' }, ttl);

  it('passes a valid token for the same store and slug, with no-store and noindex', async () => {
    const res = await run(`/_preview/store-a/home?pt=${await preview('store-a', 'home')}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-robots-tag')).toBe('noindex');
  });

  it('compares percent-decoded segments with the token', async () => {
    const res = await run(`/_preview/store-a/a%20b?pt=${await preview('store-a', 'a b')}`);
    expect(res.status).toBe(200);
  });

  it('returns a bare 403 for missing, invalid, expired, wrong-scope or mismatched tokens', async () => {
    const blocks = await signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' });
    const cases = [
      '/_preview/store-a/home',
      '/_preview/store-a/home?pt=',
      '/_preview/store-a/home?pt=garbage',
      `/_preview/store-a/home?pt=${await preview('store-a', 'home', -10)}`,
      `/_preview/store-a/home?pt=${blocks}`,
      `/_preview/store-b1/home?pt=${await preview('store-a', 'home')}`,
      `/_preview/store-a/about?pt=${await preview('store-a', 'home')}`,
      `/_preview/store-a/home/x?pt=${await preview('store-a', 'home')}`,
      `/_preview/store-a?pt=${await preview('store-a', 'home')}`,
      `/_preview/store-a/%E0%A4%A?pt=${await preview('store-a', 'home')}`,
      '/_preview',
    ];
    for (const path of cases) {
      const res = await run(path);
      expect(res.status, path).toBe(403);
      expect(await res.text(), path).toBe('Forbidden');
      expect(res.headers.get('cache-control'), path).toBe('no-store');
    }
  });
});

describe('/_blocks gate', () => {
  const blocks = (ttl?: number) => signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' }, ttl);

  it('passes bare /_blocks and /_blocks/<type> with a blocks token, with no-store and noindex', async () => {
    const pt = await blocks();
    for (const path of [`/_blocks?pt=${pt}`, `/_blocks/Banner?pt=${pt}&variant=1`]) {
      const res = await run(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
      expect(res.headers.get('cache-control'), path).toBe('no-store');
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex');
    }
  });

  it('does not host-rewrite bare /_editor and /_preview', async () => {
    expect((await run('/_editor')).headers.get('x-middleware-rewrite')).toBeNull();
  });

  it('returns a bare 403 for missing, invalid, expired or wrong-scope tokens', async () => {
    const preview = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
    const cases = [
      '/_blocks',
      '/_blocks/Banner',
      '/_blocks/Banner?pt=garbage',
      `/_blocks/Banner?pt=${await blocks(-10)}`,
      `/_blocks/Banner?pt=${preview}`,
      `/_blocks?pt=${preview}`,
    ];
    for (const path of cases) {
      const res = await run(path);
      expect(res.status, path).toBe(403);
      expect(await res.text(), path).toBe('Forbidden');
      expect(res.headers.get('cache-control'), path).toBe('no-store');
    }
  });
});
