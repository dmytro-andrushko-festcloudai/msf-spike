import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock('next/server', () => ({ connection: async () => undefined }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));

const { signPreviewToken } = await import('../../../lib/auth');
const { getData } = await import('../../../lib/data');
const live = await import('./[slug]/page');
const preview = await import('../../%5Fpreview/[storeId]/[slug]/page');
const pub = await import('../../sites/[host]/[[...slug]]/page');

const html = async (el: unknown) => renderToStaticMarkup(createElement('div', null, (await el) as never));
const liveToken = (storeId = 'store-a', slug = 'home', ttl?: number) => signPreviewToken({ storeId, slug, scope: 'live' }, ttl);
const liveProps = async (storeId: string, slug: string, pt: string | null) => ({
  params: Promise.resolve({ storeId, slug }),
  searchParams: Promise.resolve(pt === null ? {} : { pt }),
});
const publicProps = (slug?: string[]) => ({ params: Promise.resolve({ host: 'store-a.localhost', slug }) });
const main = (s: string) => /<main\b[^>]*>[\s\S]*<\/main>/.exec(s)![0];

async function publishedBanner(): Promise<string> {
  const page = await getData().pages.getPublished('store-a', 'home', 'uk');
  return String(page!.data.content.find((c) => c.type === 'Banner')!.props.title);
}

async function editDraftTitle(title: string): Promise<void> {
  const data = getData();
  const draft = await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
  const content = draft.data.content.map((c) => (c.type === 'Banner' ? { ...c, props: { ...c.props, title } } : c));
  await data.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', { ...draft.data, content }, 'editor');
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
});

describe('/_live page', () => {
  it('renders exactly what the public site renders, and the same metadata apart from robots', async () => {
    const pt = await liveToken();
    const framed = await html(live.default(await liveProps('store-a', 'home', pt)));
    const site = await html(pub.default(publicProps()));
    expect(main(framed)).toBe(main(site));
    expect(main(framed)).toContain(await publishedBanner());

    const m = await live.generateMetadata(await liveProps('store-a', 'home', pt));
    const { robots, ...rest } = m;
    const { robots: _r, ...pubRest } = await pub.generateMetadata(publicProps());
    expect(robots).toEqual({ index: false, follow: false });
    expect(rest).toEqual(pubRest);
  });

  it('renders a published tree identically to the public site, with products for a nested grid', async () => {
    const data = getData();
    const store = await data.stores.get('tenant-a', 'store-a');
    expect((await data.catalog.products(store.collectionId)).length).toBeGreaterThanOrEqual(2);
    const cards = (s: string) => s.match(/<article\b/g)?.length ?? 0;
    const before = cards(await html(pub.default(publicProps())));
    const draft = await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    const tree = {
      type: 'Stack',
      props: {
        id: 'tree-1',
        children: [
          { type: 'Text', props: { id: 'tree-t', text: 'Дерево-маркер' } },
          {
            type: 'Stack',
            props: { id: 'tree-2', children: [{ type: 'ProductGrid', props: { id: 'tree-g', collectionId: store.collectionId, limit: 2, columns: 3 } }] },
          },
        ],
      },
    };
    await data.pages.saveDraft('tenant-a', 'store-a', 'home', 'uk', { ...draft.data, content: [...draft.data.content, tree as never] }, 'editor');
    await data.publish.create('tenant-a', 'store-a');
    const framed = await html(live.default(await liveProps('store-a', 'home', await liveToken())));
    const site = await html(pub.default(publicProps()));
    expect(main(framed)).toBe(main(site));
    expect(main(site)).toContain('Дерево-маркер');
    expect(cards(site)).toBe(before + 2);
    expect(site).not.toContain('<script');
  });

  it('applies the theme and SEO settings of the published snapshot, not the live store', async () => {
    const data = getData();
    await data.stores.updateTheme('tenant-a', 'store-a', { primary: '#123456' });
    await data.stores.updateSettings('tenant-a', 'store-a', { seo: { titleTemplate: 'DRAFT %page_title%' } });
    const framed = await html(live.default(await liveProps('store-a', 'home', await liveToken())));
    expect(framed).not.toContain('#123456');
    expect(main(framed)).toBe(main(await html(pub.default(publicProps()))));
    const m = await live.generateMetadata(await liveProps('store-a', 'home', await liveToken()));
    expect(String(m.title)).not.toContain('DRAFT');
    expect(m.title).toEqual((await pub.generateMetadata(publicProps())).title);
  });

  it('does not show draft changes before publish and shows them after', async () => {
    const data = getData();
    const before = await publishedBanner();
    await editDraftTitle('Чернетка-маркер');
    const props = await liveProps('store-a', 'home', await liveToken());
    const open = await html(live.default(props));
    expect(open).toContain(before);
    expect(open).not.toContain('Чернетка-маркер');
    await data.publish.create('tenant-a', 'store-a');
    expect(await html(live.default(props))).toContain('Чернетка-маркер');
    expect(await html(live.default(await liveProps('store-a', 'home', await liveToken())))).toBe(
      await html(live.default(props)),
    );
  });

  it('answers not found for a slug or store without a published version, never the draft', async () => {
    for (const [storeId, slug] of [['store-a', 'nope'], ['tpl-fashion', 'home'], ['nope', 'home']] as const) {
      const props = await liveProps(storeId, slug, await liveToken(storeId, slug));
      await expect(Promise.resolve(live.default(props)), `${storeId}/${slug}`).rejects.toThrow('NEXT_NOT_FOUND');
      expect(await live.generateMetadata(props)).toEqual({ robots: { index: false, follow: false } });
    }
  });

  it('shows nothing for a missing, expired, other-scope, wrong-store or wrong-slug token', async () => {
    const preview = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
    const secret = await publishedBanner();
    const tokens = [
      null,
      'garbage',
      await liveToken('store-a', 'home', -10),
      preview,
      await liveToken('store-b1', 'home'),
      await liveToken('store-a', 'about'),
    ];
    for (const pt of tokens) {
      const props = await liveProps('store-a', 'home', pt);
      await expect(Promise.resolve(live.default(props))).rejects.toThrow('NEXT_NOT_FOUND');
      const m = await live.generateMetadata(props);
      expect(JSON.stringify(m)).not.toContain(secret);
      expect(m.title).toBeUndefined();
    }
  });

  it('does not read cookies or headers', async () => {
    const src = (await import('node:fs')).readFileSync(new URL('./[slug]/page.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/cookies|headers\(/);
  });
});

describe('/_preview for a missing or deleted page', () => {
  const props = async (slug: string) => ({
    params: Promise.resolve({ storeId: 'store-a', slug }),
    searchParams: Promise.resolve({ pt: await signPreviewToken({ storeId: 'store-a', slug, scope: 'preview' }) }),
  });

  it('answers not found for an unknown slug and for a soft-deleted page, with empty metadata', async () => {
    const data = getData();
    const pages = await data.pages.list('tenant-a', 'store-a');
    const victim = pages.find((p) => p.slug !== 'home')!.slug;
    await data.pages.remove('tenant-a', 'store-a', victim, 'uk');
    for (const slug of ['nope', victim]) {
      await expect(Promise.resolve(preview.default(await props(slug))), slug).rejects.toThrow('NEXT_NOT_FOUND');
      const m = await preview.generateMetadata(await props(slug));
      expect(m.title, slug).toBeUndefined();
    }
  });
});
