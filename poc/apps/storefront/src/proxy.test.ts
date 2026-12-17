import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signPreviewToken } from './lib/auth';
import { getData } from './lib/data';
import { EMBED_FRAME_SOURCES } from '@msf/block-schema';
import { POST as postOrder } from './app/api/shop/orders/route';
import { POST as postFormRoute } from './app/api/forms/[formId]/route';
import { MAINTENANCE_TEXTS } from './lib/maintenance-texts';
import { NOT_PUBLISHED_TEXTS } from './lib/not-published-texts';
import { proxy } from './proxy';

beforeEach(() => vi.stubEnv('META4_ORIGIN', 'http://127.0.0.1:3101,https://meta4.example'));
afterEach(() => vi.unstubAllEnvs());

const run = (path: string, host = 'store-a.localhost:3100') =>
  proxy(new NextRequest(`http://localhost:3100${path}`, { headers: { host } }));

const FRAMES = `frame-src ${EMBED_FRAME_SOURCES.join(' ')}`;
const ALLOWED = `frame-ancestors http://127.0.0.1:3101 https://meta4.example; ${FRAMES}`;
const NONE = `frame-ancestors 'none'; ${FRAMES}`;

describe('cart', () => {
  it('is never cached by the CDN, even for a shop site', async () => {
    expect((await run('/cart')).headers.get('cache-control')).toBe('no-store');
    expect((await run('/cart/')).headers.get('cache-control')).toBe('no-store');
  });

  it('a product page gets the site cache headers', async () => {
    expect((await run('/products/p-1')).headers.get('cache-control')).toBe('public, s-maxage=60, stale-while-revalidate=300');
  });
});

describe('shop orders', () => {
  it('passes a same-origin order to the route instead of rewriting it into the site', async () => {
    const res = await proxy(
      new NextRequest('http://store-a.localhost:3100/api/shop/orders', {
        method: 'POST',
        headers: { host: 'store-a.localhost:3100', origin: 'http://store-a.localhost:3100' },
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
});

describe('media files', () => {
  it('are served from every site host without a rewrite, so the file route answers', async () => {
    const res = await run('/media/tenant-a/websites/store-a/x.png');
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
  it('keep a policy that lets nothing run, and are never framed', async () => {
    const res = await run('/media/tenant-a/websites/store-a/x.png');
    expect(res.headers.get('content-security-policy')).toBe("sandbox; default-src 'none'; frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('are not claimed by a page slug that only starts with media', async () => {
    expect((await run('/mediakit')).headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/mediakit');
  });
  it('the upload address of a ticket is an API path and passes through', async () => {
    expect((await run('/api/media/upload/abc.1.2.sig')).headers.get('x-middleware-next')).toBe('1');
  });
});

describe('template preview pictures', () => {
  it('are served from every site host without a rewrite, with the hardening of stock pictures', async () => {
    const res = await run('/template-previews/fashion.svg');
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('are not claimed by a page slug that only starts with template-previews', async () => {
    expect((await run('/template-previewsx')).headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/template-previewsx');
  });
});

describe('shared stock pictures', () => {
  it('are served from every site host without a rewrite', async () => {
    const res = await run('/stock/landscape-sand.svg');
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
  });
  it('carry the same hardening as media files: nothing runs, never framed, no sniffing', async () => {
    const res = await run('/stock/landscape-sand.svg');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; sandbox; frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
  it('are not claimed by a page slug that only starts with stock', async () => {
    expect((await run('/stockists')).headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/stockists');
  });
});

describe('frame-src', () => {
  it('lets every page and the preview frame only the embed hosts, from the same list as the Iframe block', async () => {
    for (const path of ['/', '/products/p-1', '/api/blocks']) {
      const csp = (await run(path)).headers.get('content-security-policy')!;
      expect(csp, path).toContain(FRAMES);
      expect(csp, path).not.toMatch(/frame-src[^;]*(\*|http:|data:)/);
    }
  });
});

describe('frame-ancestors', () => {
  it('lets Meta4 frame /_preview and /_blocks', async () => {
    const pt = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
    for (const path of [`/_preview/store-a/home?pt=${pt}`, '/_blocks', '/_blocks/Divider']) {
      expect((await run(path)).headers.get('content-security-policy'), path).toBe(ALLOWED);
    }
  });

  it('reads META4_ORIGIN per request', async () => {
    vi.stubEnv('META4_ORIGIN', 'https://other.example');
    expect((await run('/_blocks')).headers.get('content-security-policy')).toBe(
      `frame-ancestors https://other.example; ${FRAMES}`,
    );
  });

  it('forbids framing everything else, unknown hosts included', async () => {
    for (const path of ['/', '/catalog', '/sitemap.xml', '/robots.txt', '/api/stores', '/_next/static/x.js', '/_previewx', '/_editor/store-a/home']) {
      expect((await run(path)).headers.get('content-security-policy'), path).toBe(NONE);
    }
    expect((await run('/', 'bad_host')).headers.get('content-security-policy')).toBe(NONE);
  });

  it('adds nosniff and no-referrer to every response', async () => {
    for (const path of ['/', '/api/stores', '/_blocks', '/_preview/store-a/home']) {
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
      `/_blocks/Divider?pt=${blocks}`,
      '/block-previews/HeroSection.png',
      '/block-icons/Divider.svg',
      '/block-assets/placeholder-square.svg',
      '/bench/mui',
      '/bench/base-ui',
      '/favicon.ico',
    ]) {
      const res = await run(path);
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
    }
    expect((await run('/', 'bad_host')).status).toBe(404);
  });

  it('still rewrites paths that merely start with bench', async () => {
    expect((await run('/benchmark')).headers.get('x-middleware-rewrite')).toBe(
      'http://localhost:3100/sites/store-a.localhost/benchmark',
    );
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

describe('/_preview compatibility and public paths', () => {
  it('still opens /_preview with a legacy token that has no scope claim', async () => {
    const legacy = await new SignJWT({ storeId: 'store-a', slug: 'home' })
      .setProtectedHeader({ alg: 'HS256' })
      .setAudience('preview')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode('poc-dev-secret-not-for-production'));
    expect((await run(`/_preview/store-a/home?pt=${legacy}`)).status).toBe(200);
  });

  it("keeps public site paths unframeable, even ones that look like service routes", async () => {
    for (const path of ['/', '/home', '/_previewx/store-a/home', '/preview/store-a/home', '/_live/store-a/home']) {
      expect((await run(path)).headers.get('content-security-policy'), path).toBe(NONE);
    }
  });
});

describe('/_blocks gate', () => {
  const blocks = (ttl?: number) => signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' }, ttl);

  it('passes bare /_blocks and /_blocks/<type> with a blocks token, with no-store and noindex', async () => {
    const pt = await blocks();
    for (const path of [`/_blocks?pt=${pt}`, `/_blocks/Divider?pt=${pt}&variant=1`]) {
      const res = await run(path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
      expect(res.headers.get('cache-control'), path).toBe('no-store');
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex');
    }
  });

  it('host-rewrites /_editor, which is no longer a reserved path', async () => {
    expect((await run('/_editor/store-a/home')).headers.get('x-middleware-rewrite')).toBe(
      'http://localhost:3100/sites/store-a.localhost/_editor/store-a/home',
    );
  });

  it('returns a bare 403 for missing, invalid, expired or wrong-scope tokens', async () => {
    const preview = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
    const cases = [
      '/_blocks',
      '/_blocks/Divider',
      '/_blocks/Divider?pt=garbage',
      `/_blocks/Divider?pt=${await blocks(-10)}`,
      `/_blocks/Divider?pt=${preview}`,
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

describe('CORS on /api', () => {
  const ORIGIN = 'http://127.0.0.1:3101';
  const api = (path: string, init: { method?: string; origin?: string | null; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { host: 'localhost:3100', ...init.headers };
    if (init.origin != null) headers.origin = init.origin;
    return proxy(new NextRequest(`http://localhost:3100${path}`, { method: init.method ?? 'GET', headers }));
  };
  const preflight = (origin: string | null, path = '/api/stores') =>
    api(path, { method: 'OPTIONS', origin, headers: { 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-evil, authorization' } });
  const corsHeaders = (res: Response) => [...res.headers.keys()].filter((k) => k.startsWith('access-control-'));

  it('echoes an allowed origin with Vary: Origin on /api paths, including the public catalog', async () => {
    for (const path of ['/api/stores', '/api/blocks', '/api/blocks/products']) {
      const res = await api(path, { origin: ORIGIN });
      expect(res.headers.get('access-control-allow-origin'), path).toBe(ORIGIN);
      expect(res.headers.get('vary'), path).toBe('Origin');
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
      expect(res.headers.get('access-control-allow-credentials'), path).toBeNull();
      expect(res.headers.get('access-control-expose-headers'), path).toBeNull();
    }
  });

  it('echoes each of several allowed origins individually', async () => {
    for (const o of ['http://127.0.0.1:3101', 'https://meta4.example']) {
      expect((await api('/api/blocks', { origin: o })).headers.get('access-control-allow-origin')).toBe(o);
    }
  });

  it('adds no CORS headers, only Vary, for other, null, malformed or missing origins', async () => {
    const origins = [
      'https://evil.example',
      'null',
      '*',
      '',
      `${ORIGIN}/`,
      'http://127.0.0.1:3102',
      'http://127.0.0.1',
      'HTTP://127.0.0.1:3101',
      'https://META4.example',
      'https://meta4.example.evil.example',
      'https://evil.example https://meta4.example',
      `${ORIGIN},https://meta4.example`,
      null,
    ];
    for (const origin of origins) {
      const res = await api('/api/blocks', { origin });
      expect(corsHeaders(res), String(origin)).toEqual([]);
      expect(res.headers.get('vary'), String(origin)).toBe('Origin');
      expect(res.headers.get('x-middleware-next'), String(origin)).toBe('1');
    }
  });

  it('adds no CORS headers outside /api', async () => {
    for (const path of ['/', '/catalog', '/_blocks', '/apix', '/_next/static/x.js']) {
      const res = await api(path, { origin: ORIGIN });
      expect(corsHeaders(res), path).toEqual([]);
      expect(res.headers.get('vary'), path).toBeNull();
    }
  });

  it('answers an allowed preflight with 204 and the fixed headers, without reaching a handler', async () => {
    for (const path of ['/api/stores', '/api/blocks', '/api/blocks/products', '/api/does-not-exist']) {
      const res = await preflight(ORIGIN, path);
      expect(res.status, path).toBe(204);
      expect(res.headers.get('x-middleware-next'), path).toBeNull();
      expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
      expect(res.headers.get('access-control-allow-methods')).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
      expect(res.headers.get('access-control-allow-headers')).toBe('Authorization, Content-Type');
      expect(res.headers.get('access-control-max-age')).toBe('600');
      expect(res.headers.get('vary')).toBe('Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
      expect(res.headers.get('access-control-allow-credentials')).toBeNull();
      expect(res.headers.get('content-security-policy')).toBe(NONE);
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('referrer-policy')).toBe('no-referrer');
      expect(await res.text()).toBe('');
    }
  });

  it('rejects a preflight from another origin with a bare 403 and no CORS headers', async () => {
    for (const origin of ['https://evil.example', 'null', `${ORIGIN}/`, 'http://127.0.0.1:3102', '*']) {
      const res = await preflight(origin);
      expect(res.status, origin).toBe(403);
      expect(corsHeaders(res), origin).toEqual([]);
      expect(res.headers.get('x-middleware-next'), origin).toBeNull();
      expect(res.headers.get('content-security-policy'), origin).toBe(NONE);
    }
  });

  it('does not treat an OPTIONS without Access-Control-Request-Method as a preflight', async () => {
    const res = await api('/api/stores', { method: 'OPTIONS', origin: ORIGIN });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(res.headers.get('access-control-allow-methods')).toBeNull();
  });

  it('never answers a preflight outside /api', async () => {
    const res = await preflight(ORIGIN, '/catalog');
    expect(corsHeaders(res)).toEqual([]);
    expect(res.status).not.toBe(204);
  });

  it('never emits * or credentials', async () => {
    const all = [
      await api('/api/blocks', { origin: ORIGIN }),
      await api('/api/blocks'),
      await preflight(ORIGIN),
      await preflight('https://evil.example'),
    ];
    for (const res of all) {
      expect(res.headers.get('access-control-allow-origin')).not.toBe('*');
      expect(res.headers.get('access-control-allow-credentials')).toBeNull();
    }
  });
});

describe('cache policy of public pages', () => {
  const EDGE = 'public, s-maxage=31536000, stale-while-revalidate=86400';
  const SHORT = 'public, s-maxage=60, stale-while-revalidate=300';

  it('follows the deployment profile of the store the host resolves to, with its tag', async () => {
    for (const [host, cache, tag] of [
      ['site-b4.localhost:3100', EDGE, 'store:site-b4'],
      ['store-a.localhost:3100', SHORT, 'store:store-a'],
      ['store-b1.localhost:3100', SHORT, 'store:store-b1'],
    ] as const) {
      for (const path of ['/', '/contact', '/sitemap.xml']) {
        const res = await run(path, host);
        expect(res.headers.get('x-middleware-rewrite'), host + path).toMatch(/\/sites\//);
        expect(res.headers.get('cache-control'), host + path).toBe(cache);
        expect(res.headers.get('cache-tag'), host + path).toBe(tag);
      }
    }
  });

  it('switches to the dynamic policy once a static site is upgraded', async () => {
    const data = getData();
    await data.stores.update('tenant-b', 'site-b4', { serveType: 'dynamic' }, 'user-b');
    try {
      expect((await run('/', 'site-b4.localhost')).headers.get('cache-control')).toBe(SHORT);
    } finally {
      delete (globalThis as { __pocData?: unknown }).__pocData;
    }
  });

  it('adds none for a host no store has', async () => {
    const res = await run('/', 'nobody.localhost:3100');
    expect(res.headers.get('x-middleware-rewrite')).toBe('http://localhost:3100/sites/nobody.localhost');
    expect(res.headers.get('cache-control')).toBeNull();
    expect(res.headers.get('cache-tag')).toBeNull();
  });

  it('keeps no-store and no tag on preview, blocks and API paths of a site host', async () => {
    const pt = await signPreviewToken({ storeId: 'site-b4', slug: 'home', scope: 'preview' });
    const blocks = await signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' });
    for (const path of [`/_preview/site-b4/home?pt=${pt}`, `/_blocks?pt=${blocks}`, '/_preview/site-b4/home']) {
      const res = await run(path, 'site-b4.localhost:3100');
      expect(res.headers.get('cache-control'), path).toBe('no-store');
      expect(res.headers.get('cache-tag'), path).toBeNull();
    }
    expect((await run('/api/stores', 'site-b4.localhost:3100')).headers.get('cache-tag')).toBeNull();
  });
});

describe('shop order route', () => {
  it('lets a same-origin POST through, with no origin allow-list check', async () => {
    const res = await proxy(
      new NextRequest('http://localhost:3100/api/shop/orders', {
        method: 'POST',
        headers: { host: 'store-a.localhost:3100', origin: 'http://store-a.localhost:3100' },
      }),
    );
    expect(res.status).not.toBe(403);
  });
});

describe('language prefixes', () => {
  const HOST = 'store-a.localhost:3100';
  const reset = () => delete (globalThis as { __pocData?: unknown }).__pocData;
  const requestLocale = (res: Response) => res.headers.get('x-middleware-request-x-site-locale');
  const withEnglish = async () => {
    reset();
    await getData().locales.add('tenant-a', 'store-a', { locale: 'en', copyFrom: true });
  };
  afterEach(reset);

  it('rewrites a prefixed address to the page of that language and tells the page the language', async () => {
    await withEnglish();
    const res = await run('/en/about', HOST);
    expect(res.headers.get('x-middleware-rewrite')).toBe('http://localhost:3100/sites/store-a.localhost/about');
    expect(requestLocale(res)).toBe('en');
    const home = await run('/en', HOST);
    expect(home.headers.get('x-middleware-rewrite')).toBe('http://localhost:3100/sites/store-a.localhost');
    expect(requestLocale(home)).toBe('en');
  });

  it('serves an address without a prefix in the default language', async () => {
    await withEnglish();
    const res = await run('/about', HOST);
    expect(res.headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/about');
    expect(requestLocale(res)).toBe('uk');
  });

  it('answers 308 from the prefix of the default language, keeping the query', async () => {
    await withEnglish();
    const res = await run('/uk/about?x=1&y=a%20b', HOST);
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('http://store-a.localhost:3100/about?x=1&y=a%20b');
    expect((await run('/uk', HOST)).headers.get('location')).toBe('http://store-a.localhost:3100/');
    expect((await run('/EN/about', HOST)).headers.get('location')).toBe('http://store-a.localhost:3100/en/about');
  });

  it('reads a code the site does not have as a page address', async () => {
    await withEnglish();
    const de = await run('/de/about', HOST);
    expect(de.status).toBe(200);
    expect(de.headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/de/about');
    expect(requestLocale(de)).toBe('uk');
    reset();
    const noEnglish = await run('/en/about', HOST);
    expect(noEnglish.headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/en/about');
    expect(requestLocale(noEnglish)).toBe('uk');
  });

  it('serves the sitemap of each language of the site, the default one without a redirect', async () => {
    await withEnglish();
    for (const locale of ['uk', 'en']) {
      const res = await run(`/${locale}/sitemap.xml`, HOST);
      expect(res.status, locale).toBe(200);
      expect(res.headers.get('x-middleware-rewrite'), locale).toBe('http://localhost:3100/sites/store-a.localhost/sitemap.xml');
      expect(res.headers.get('x-middleware-request-x-site-sitemap'), locale).toBe(locale);
      expect(requestLocale(res), locale).toBe(locale);
      expect(res.headers.get('cache-tag'), locale).toBe('store:store-a');
    }
    const index = await run('/sitemap.xml', HOST);
    expect(index.headers.get('x-middleware-request-x-site-sitemap')).toBeNull();
  });

  it('reads a sitemap of a language the site does not have as a page address, and never takes the header from the browser', async () => {
    await withEnglish();
    const pl = await run('/pl/sitemap.xml', HOST);
    expect(pl.headers.get('x-middleware-request-x-site-sitemap')).toBeNull();
    const forged = await proxy(new NextRequest('http://store-a.localhost:3100/sitemap.xml', { headers: { host: HOST, 'x-site-sitemap': 'en' } }));
    expect(forged.headers.get('x-middleware-request-x-site-sitemap')).toBeNull();
  });

  it('never lets the browser choose the language through the header', async () => {
    await withEnglish();
    const res = await proxy(new NextRequest('http://store-a.localhost:3100/about', { headers: { host: HOST, 'x-site-locale': 'pl' } }));
    expect(requestLocale(res)).toBe('uk');
  });

  it('never redirects to another host', async () => {
    await withEnglish();
    for (const path of ['/uk//evil.test', '/uk/\\evil.test', '/uk/%2F%2Fevil.test', '/EN//evil.test', '/uk///evil.test/x?next=//evil.test']) {
      const res = await run(path, HOST);
      expect(res.status, path).toBe(308);
      const location = new URL(res.headers.get('location')!);
      expect(location.host, path).toBe('store-a.localhost:3100');
      expect(location.pathname.startsWith('//'), path).toBe(false);
      expect(location.pathname.includes('\\'), path).toBe(false);
    }
  });

  it('keeps https when the request came in over it behind a proxy', async () => {
    await withEnglish();
    const res = await proxy(new NextRequest('http://store-a.localhost:3100/uk/about', { headers: { host: HOST, 'x-forwarded-proto': 'https' } }));
    expect(res.headers.get('location')).toBe('https://store-a.localhost:3100/about');
  });

  it('does not let a shared cache keep a redirect, since the default language can change', async () => {
    await withEnglish();
    const res = await run('/uk/about', HOST);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('cache-tag')).toBeNull();
  });

  it('keeps the cart and checkout of a language out of every shared cache', async () => {
    await withEnglish();
    expect((await run('/en/cart', HOST)).headers.get('cache-control')).toBe('no-store');
    expect((await run('/en/order/abc', HOST)).headers.get('cache-control')).toBe('no-store');
    expect((await run('/en/about', HOST)).headers.get('cache-control')).toBe('public, s-maxage=60, stale-while-revalidate=300');
  });

  it('does not take a prefixed API or media path for a real one: the redirect lands on it', async () => {
    await withEnglish();
    expect((await run('/en/api/stores', HOST)).headers.get('x-middleware-rewrite')).toContain('/sites/store-a.localhost/api/stores');
    expect((await run('/api/stores', HOST)).headers.get('x-middleware-next')).toBe('1');
    expect((await run('/uk/media/x.png', HOST)).status).toBe(308);
  });

  it('knows nothing of prefixes on a host no store has', async () => {
    const res = await run('/uk/about', 'nobody.localhost:3100');
    expect(res.status).toBe(200);
    expect(res.headers.get('x-middleware-rewrite')).toBe('http://localhost:3100/sites/nobody.localhost/uk/about');
  });

  it('redirects to the host of the request, not to the internal origin of the URL', async () => {
    await withEnglish();
    const res = await proxy(new NextRequest('http://internal.cluster:8080/uk/about?x=1', { headers: { host: 'store-a.localhost:3100' } }));
    expect(res.headers.get('location')).toBe('http://store-a.localhost:3100/about?x=1');
    const plain = await proxy(new NextRequest('http://internal.cluster:8080/uk', { headers: { host: 'store-a.localhost' } }));
    expect(plain.headers.get('location')).toBe('http://store-a.localhost/');
  });

  it('drops a language header the browser sent on API, media and preview paths too', async () => {
    const api = await proxy(new NextRequest('http://localhost:3100/api/stores', { headers: { host: HOST, 'x-site-locale': 'pl' } }));
    expect(api.headers.get('x-middleware-request-x-site-locale')).toBeNull();
    expect(api.headers.get('x-middleware-override-headers')).toContain('host');
    expect(api.headers.get('x-middleware-override-headers')).not.toContain('x-site-locale');
    expect(api.headers.get('x-middleware-next')).toBe('1');
    const media = await proxy(new NextRequest('http://localhost:3100/media/a/b.png', { headers: { host: HOST, 'x-site-locale': 'pl' } }));
    expect(media.headers.get('x-middleware-override-headers')).not.toContain('x-site-locale');
  });
});

describe('maintenance mode', () => {
  const HOST = 'store-a.localhost:3100';
  const reset = () => delete (globalThis as { __pocData?: unknown }).__pocData;
  const close = async (storeId = 'store-a', tenantId = 'tenant-a', text?: string) => {
    const data = getData();
    await data.stores.updateSettings(tenantId, storeId, { maintenance: { enabled: true, ...(text ? { text } : {}) } }, 'user');
    await data.publish.create(tenantId, storeId, 'user', { settings: true });
  };
  const SELF = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'";
  afterEach(reset);

  it('answers 503 for every path of the host, with no cache and no tag', async () => {
    await getData().locales.add('tenant-a', 'store-a', { locale: 'en', copyFrom: true });
    await close();
    for (const path of ['/', '/about', '/en/about', '/cart', '/order/x', '/checkout', '/products', '/sitemap.xml', '/uk/sitemap.xml', '/en/sitemap.xml', '/robots.txt', '/uk/about', '/uk', '/uk/']) {
      const res = await run(path, HOST);
      expect(res.status, path).toBe(503);
      expect(res.headers.get('retry-after'), path).toBe('3600');
      expect(res.headers.get('cache-control'), path).toBe('no-store');
      expect(res.headers.get('cache-tag'), path).toBeNull();
      expect(res.headers.get('location'), path).toBeNull();
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
    }
  });

  it('keeps its own policy and shows only the heading, the message and the site name', async () => {
    await close('store-a', 'tenant-a', 'Back at noon');
    const res = await run('/', HOST);
    expect(res.headers.get('content-security-policy')).toBe(SELF);
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain(MAINTENANCE_TEXTS.uk.title);
    expect(html).toContain('Back at noon');
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/<(?:a|nav|header|footer|img)\b/);
  });

  it('serves the preview, the blocks, the media and the assets as before', async () => {
    await close();
    const pt = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
    const blocks = await signPreviewToken({ storeId: '*', slug: '*', scope: 'blocks' });
    for (const path of [`/_preview/store-a/home?pt=${pt}`, `/_blocks?pt=${blocks}`, '/media/tenant-a/websites/store-a/x.png', '/_next/static/x.js', '/api/stores']) {
      const res = await run(path, HOST);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('x-middleware-next'), path).toBe('1');
    }
    expect((await run('/_preview/store-a/home', HOST)).status).toBe(403);
  });

  it('does not touch another site', async () => {
    await close();
    const res = await run('/', 'store-b1.localhost:3100');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-tag')).toBe('store:store-b1');
  });

  it('does not close a site because of its draft, and a site never published stays open', async () => {
    await getData().stores.updateSettings('tenant-a', 'store-a', { maintenance: { enabled: true } }, 'user');
    expect((await run('/', HOST)).status).toBe(200);
  });

  it('opens the site again at once when the version without it is live again', async () => {
    const data = getData();
    const before = (await data.publish.list('tenant-a', 'store-a'))[0]!;
    await close();
    expect((await run('/', HOST)).status).toBe(503);
    await data.publish.rollback('tenant-a', 'store-a', before.id, 'user');
    const open = await run('/', HOST);
    expect(open.status).toBe(200);
    expect(open.headers.get('cache-tag')).toBe('store:store-a');
    expect(open.headers.get('cache-control')).toBe('public, s-maxage=60, stale-while-revalidate=300');
  });

  it('opens the site once maintenance is switched off and published', async () => {
    await close();
    const data = getData();
    await data.stores.updateSettings('tenant-a', 'store-a', { maintenance: { enabled: false } }, 'user');
    expect((await run('/', HOST)).status).toBe(503);
    await data.publish.create('tenant-a', 'store-a', 'user', { settings: true });
    expect((await run('/', HOST)).status).toBe(200);
  });

  it('closes every method of the host, and a header the browser sent changes nothing', async () => {
    await close();
    for (const method of ['HEAD', 'OPTIONS', 'POST', 'PUT', 'DELETE']) {
      const res = await proxy(new NextRequest('http://localhost:3100/about', { method, headers: { host: HOST } }));
      expect(res.status, method).toBe(503);
      expect(res.headers.get('cache-control'), method).toBe('no-store');
    }
    const spoofed = await proxy(new NextRequest('http://localhost:3100/about', { headers: { host: HOST, 'x-site-locale': 'pl', 'x-site-sitemap': 'pl' } }));
    expect(spoofed.status).toBe(503);
    expect(await spoofed.text()).toContain(MAINTENANCE_TEXTS.uk.title);
  });

  it('closes the host written with a trailing dot, in capitals or with a port', async () => {
    await close();
    for (const host of ['store-a.localhost.', 'STORE-A.LOCALHOST', 'Store-A.localhost:8080', 'store-a.localhost.:3100']) {
      expect((await run('/about', host)).status, host).toBe(503);
    }
  });

  it('reaches the form and order routes through the proxy and they answer 503, creating nothing', async () => {
    await close();
    const sent = { host: HOST, origin: `http://${HOST}`, 'content-type': 'application/json' };
    const order = new NextRequest('http://localhost:3100/api/shop/orders', { method: 'POST', headers: sent, body: '{}' });
    expect((await proxy(order)).headers.get('x-middleware-next')).toBe('1');
    expect((await postOrder(order)).status).toBe(503);
    const form = new NextRequest('http://localhost:3100/api/forms/contact-form', { method: 'POST', headers: sent, body: '{}' });
    expect((await proxy(form)).headers.get('x-middleware-next')).toBe('1');
    expect((await postFormRoute(form, { params: Promise.resolve({ formId: 'contact-form' }) })).status).toBe(503);
    expect(await getData().shop.orders('tenant-a', 'store-a')).toHaveLength(0);
  });

  it('closes a site only when the published settings say so, even when the host has other casing', async () => {
    await close();
    expect((await run('/', 'STORE-A.localhost:3100')).status).toBe(503);
  });
});

describe('a site that was never published', () => {
  const HOST = 'fresh-site.localhost:3100';
  const reset = () => delete (globalThis as { __pocData?: unknown }).__pocData;
  const make = async () => {
    const site = await getData().stores.create('tenant-a', { name: 'Fresh <b>site</b>', subdomain: 'fresh-site', templateId: 'tpl-business' }, 'user');
    await getData().pages.saveDraft('tenant-a', site.id, 'home', site.locales[0]!, { content: [{ type: 'Text', props: { id: 't', text: 'DRAFT-SECRET' } }], root: { props: { title: 'Draft' } } } as never, 'editor', 'user');
    return site;
  };
  afterEach(reset);

  it('shows a plain "not published yet" page for every path, never the draft', async () => {
    await make();
    for (const path of ['/', '/about', '/home', '/cart', '/products', '/sitemap.xml', '/robots.txt', '/uk/about']) {
      const res = await run(path, HOST);
      expect(res.status, path).toBe(404);
      expect(res.headers.get('cache-control'), path).toBe('no-store');
      expect(res.headers.get('x-robots-tag'), path).toBe('noindex');
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(res.headers.get('cache-tag'), path).toBeNull();
      const html = await res.text();
      expect(html, path).toContain(NOT_PUBLISHED_TEXTS.uk.title);
      expect(html, path).not.toContain('DRAFT-SECRET');
      expect(html, path).not.toContain('<script');
    }
  });

  it('keeps its own strict policy and escapes the site name', async () => {
    await make();
    const res = await run('/', HOST);
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
    const html = await res.text();
    expect(html).toContain('Fresh &lt;b&gt;site&lt;/b&gt;');
    expect(html).not.toContain('<b>site');
  });

  it('still lets the editor preview, the media and the API through', async () => {
    const site = await make();
    const pt = await signPreviewToken({ storeId: site.id, slug: 'home', scope: 'preview' });
    for (const path of [`/_preview/${site.id}/home?pt=${pt}`, '/media/tenant-a/websites/x/x.png', '/api/stores']) {
      expect((await run(path, HOST)).status, path).toBe(200);
    }
  });

  it('serves the site as soon as it is published, and does not touch a published one', async () => {
    const site = await make();
    expect((await run('/', HOST)).status).toBe(404);
    await getData().publish.create('tenant-a', site.id, 'user');
    const live = await run('/', HOST);
    expect(live.status).toBe(200);
    expect(live.headers.get('cache-tag')).toBe(`store:${site.id}`);
    expect((await run('/', 'store-a.localhost:3100')).status).toBe(200);
  });
});
