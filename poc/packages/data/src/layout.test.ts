import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validatePage, validateTree, walkNodes, type PageData, type PageNode } from '@msf/block-schema';
import { bodyOf, composePage, defaultLayout, layoutOf, siteFooter, siteHeader } from './layout';
import { createMockData } from './mock-data';

const text = (id: string): PageNode => ({ type: 'Text', props: { id, text: 'Hi', variant: 'body' } as PageNode['props'] });
const page = (content: PageNode[]): PageData => ({ root: { props: { title: 'T' } }, content });
const typesOf = (nodes: PageNode[]) => {
  const out: string[] = [];
  walkNodes(nodes, (n) => out.push(n.type));
  return out;
};

describe('the site header and footer', () => {
  const nav = [{ label: 'Shop', href: '/catalog' }, { label: 'About', href: '/about' }];
  const blockOf = (zone: PageNode, type: string) => (zone.props.children as PageNode[]).find((n) => n.type === type)!;

  it('are valid pages around a body', () => {
    const data = page([siteHeader(nav), text('body'), siteFooter('© 2026 Grain', nav)]);
    expect(validatePage(data).ok).toBe(true);
    expect(validateTree([siteHeader(nav, { showCart: true }), siteFooter('©', nav, true)])).toEqual([]);
  });

  it('keep the reserved id and tag of the zone and put the ready block inside it', () => {
    const header = siteHeader(nav);
    const footer = siteFooter('© 2026 Grain', nav);
    expect(header.type).toBe('Stack');
    expect(header.props).toMatchObject({ id: 'site-header', as: 'header' });
    expect(footer.props).toMatchObject({ id: 'site-footer', as: 'footer' });
    expect(typesOf([header])).toEqual(['Stack', 'SiteHeader']);
    expect(typesOf([footer])).toEqual(['Stack', 'SiteFooter']);
  });

  it('give a new header the look of lying over the first section of the home page, readable on the hero, solid after scrolling', () => {
    expect(blockOf(siteHeader(nav), 'SiteHeader').props).toMatchObject({ layout: 'split', overlay: 'home', textColor: 'light', afterScroll: 'solid' });
  });

  it('write the scroll behaviour of the header zone as autoHide, since a missing value means static', () => {
    expect(siteHeader(nav).props).toMatchObject({ headerScroll: 'autoHide' });
    expect(siteFooter('©', nav).props).not.toHaveProperty('headerScroll');
  });

  it('carry the menu in the header block and the links in one footer column', () => {
    expect(blockOf(siteHeader(nav), 'SiteHeader').props).toMatchObject({ items: nav, showCart: false, showLanguageSwitcher: true });
    expect(blockOf(siteFooter('©', nav), 'SiteFooter').props).toMatchObject({ columns: [{ title: 'Links', links: nav }], copyright: '©' });
    expect(blockOf(siteFooter('©', nav, false, { columnTitle: 'Menu' }), 'SiteFooter').props).toMatchObject({ columns: [{ title: 'Menu', links: nav }] });
    expect(blockOf(siteFooter('©', []), 'SiteFooter').props).toMatchObject({ columns: [] });
  });

  it('switch the cart on only when asked, and the contacts only when asked', () => {
    expect(blockOf(siteHeader(nav, { showCart: true }), 'SiteHeader').props).toMatchObject({ showCart: true });
    expect(blockOf(siteFooter('©', nav, true), 'SiteFooter').props).toMatchObject({ showContacts: true });
    expect(blockOf(siteFooter('©', nav), 'SiteFooter').props).toMatchObject({ showContacts: false });
  });

  it('are told apart from the body by their reserved ids, not by a type', () => {
    const data = page([siteHeader(nav), text('body'), siteFooter('©', nav)]);
    expect(layoutOf(data.content).header.map((n) => n.props.id)).toEqual(['site-header']);
    expect(layoutOf(data.content).footer.map((n) => n.props.id)).toEqual(['site-footer']);
    expect(bodyOf(data).content.map((n) => n.props.id)).toEqual(['body']);
  });

  it('are not mistaken for a body Stack', () => {
    const stack: PageNode = { type: 'Stack', props: { id: 'my-stack', as: 'header', direction: 'row', children: [] } as PageNode['props'] };
    expect(layoutOf([stack])).toEqual({ header: [], footer: [] });
    expect(bodyOf(page([stack])).content).toHaveLength(1);
  });

  it('put the body between them when a page is composed', () => {
    const layout = defaultLayout('Grain', 2026);
    const shown = composePage(layout, page([text('body')]));
    expect(shown.content.map((n) => n.props.id)).toEqual(['site-header', 'body', 'site-footer']);
  });

  it('start with the ready blocks in the default layout, and without a cart', () => {
    const { header, footer } = defaultLayout('Grain', 2026);
    expect(typesOf(header)).toContain('SiteHeader');
    expect(typesOf(footer)).toContain('SiteFooter');
    expect(header[0]!.props).toMatchObject({ headerScroll: 'autoHide' });
    expect(blockOf(header[0]!, 'SiteHeader').props).toMatchObject({ showCart: false });
    expect(JSON.stringify(footer)).toContain('© 2026 Grain');
    expect(validateTree([...header, ...footer])).toEqual([]);
  });

  it('give a new footer the contacts of the site settings, which stay off in footers made without them', () => {
    expect(blockOf(defaultLayout('Grain', 2026).footer[0]!, 'SiteFooter').props).toMatchObject({ showContacts: true });
    expect(blockOf(siteFooter('©', []), 'SiteFooter').props).toMatchObject({ showContacts: false });
  });
});

describe('seeded sites', () => {
  it('give every published page the same header and footer by id', async () => {
    const data = createMockData();
    const home = await data.pages.getPublished('store-a', '', 'uk');
    const ids = home!.data.content.map((n) => n.props.id);
    expect(ids[0]).toBe('site-header');
    expect(ids.at(-1)).toBe('site-footer');
    expect(home!.data.content.every((n) => n.type !== ('Header' as string) && n.type !== ('Footer' as string))).toBe(true);
  });
});

describe('the seeded sites and templates', () => {
  const T = 'tenant-a';
  const headerOf = (content: PageNode[]) => content.find((n) => n.props.id === 'site-header')!.props.children as PageNode[];
  const headerBlock = async (storeId: string, locale = 'uk') => {
    const home = await createMockData().pages.getPublished(storeId, '', locale);
    const header = home!.data.content.find((n) => n.props.id === 'site-header')!;
    return { header, block: headerOf([header]).find((n) => n.type === 'SiteHeader')! };
  };

  it('wear the ready header and footer and a header that hides on scroll on every page', async () => {
    const data = createMockData();
    for (const id of ['store-a', 'site-b4']) {
      const home = await data.pages.getPublished(id, '', 'uk');
      expect(typesOf(home!.data.content), id).toEqual(expect.arrayContaining(['SiteHeader', 'SiteFooter']));
      expect(home!.data.content.find((n) => n.props.id === 'site-header')!.props).toMatchObject({ headerScroll: 'autoHide' });
      expect(validatePage(home!.data).ok, id).toBe(true);
    }
  });

  it('show the cart in the header of the shops and not of the other sites', async () => {
    expect((await headerBlock('store-a')).block.props).toMatchObject({ showCart: true });
    expect((await headerBlock('site-b4')).block.props).toMatchObject({ showCart: false });
  });

  it('show the cart in the header of the shop templates and of nothing else the platform offers', async () => {
    const d = createMockData();
    const showCart = new Map<string, unknown>();
    for (const t of await d.stores.listTemplates()) {
      const zone = t.layouts!.uk!.header[0];
      if (zone) showCart.set(t.id, headerOf(t.layouts!.uk!.header).find((n) => n.type === 'SiteHeader')!.props.showCart);
    }
    expect(showCart.get('tpl-fashion')).toBe(true);
    expect(showCart.get('tpl-grocery')).toBe(true);
    for (const id of ['tpl-business', 'tpl-landing', 'tpl-blog', 'tpl-event']) expect(showCart.get(id), id).toBe(false);
    expect([...showCart.values()].filter(Boolean)).toHaveLength(2);
  });

  it('give a site made from a template a copy of the ready header, with the cart of its kind', async () => {
    const d = createMockData();
    const shop = await d.stores.create(T, { name: 'Shop', subdomain: 'from-shop', templateId: 'tpl-fashion' }, 'user-a');
    const blog = await d.stores.create(T, { name: 'Blog', subdomain: 'from-blog', templateId: 'tpl-blog' }, 'user-a');
    const of = async (id: string) => headerOf((await d.pages.getDraft(T, id, 'home', 'uk')).data.content).find((n) => n.type === 'SiteHeader')!;
    expect((await of(shop.id)).props).toMatchObject({ showCart: true });
    expect((await of(blog.id)).props).toMatchObject({ showCart: false });
    expect((await d.pages.getDraft(T, shop.id, 'home', 'uk')).data.content.find((n) => n.props.id === 'site-header')!.props).toMatchObject({ headerScroll: 'autoHide' });
  });
});

describe('a site that was made before the ready blocks', () => {
  it('keeps its own header when the state file is read again', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'layout-'));
    const statePath = join(dir, 'state.json');
    const first = createMockData({ statePath });
    const s = await first.stores.create('tenant-a', { name: 'Old', subdomain: 'old-header', templateId: 'tpl-fashion' }, 'user-a');
    await first.publish.create('tenant-a', s.id, 'user-a');

    const old = { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'row', children: [{ type: 'Link', props: { id: 'site-header-logo', text: 'Old logo', href: '/' } }] } };
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.stores[s.id].layouts.uk.header = [old];
    for (const version of raw.versions[s.id].list) version.layouts.uk.header = [old];
    writeFileSync(statePath, JSON.stringify(raw));

    const reread = createMockData({ statePath });
    const header = (data: PageData) => data.content.find((n) => n.props.id === 'site-header')!;
    expect(header((await reread.pages.getDraft('tenant-a', s.id, 'home', 'uk')).data)).toEqual(old);
    expect(header((await reread.pages.getPublished(s.id, 'home', 'uk'))!.data)).toEqual(old);
    expect(typesOf((await reread.pages.getDraft('tenant-a', s.id, 'home', 'uk')).data.content)).not.toContain('SiteHeader');
  });
});

describe('a language added to a site', () => {
  const T = 'tenant-a';
  const setup = async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'Shop', subdomain: 'lang-parts', templateId: 'tpl-fashion' }, 'user-a');
    return { d, id: s.id };
  };
  const zonesOf = async (d: ReturnType<typeof createMockData>, id: string, locale: string) => {
    const content = (await d.pages.getDraft(T, id, 'cart', locale)).data.content;
    return { header: content.filter((n) => n.props.id === 'site-header'), footer: content.filter((n) => n.props.id === 'site-footer') };
  };

  it('with a copy has the ready header and footer of the default language, with the same menu and a header that hides on scroll', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    const home = await d.pages.getDraft(T, id, 'home', 'en');
    const uk = await d.pages.getDraft(T, id, 'home', 'uk');
    const zone = (data: PageData, part: string) => data.content.find((n) => n.props.id === part)!;
    expect(zone(home.data, 'site-header')).toEqual(zone(uk.data, 'site-header'));
    expect(zone(home.data, 'site-footer')).toEqual(zone(uk.data, 'site-footer'));
    expect(zone(home.data, 'site-header').props).toMatchObject({ headerScroll: 'autoHide' });
    expect(typesOf(home.data.content)).toEqual(expect.arrayContaining(['SiteHeader', 'SiteFooter']));
  });

  it('without a copy still gets the ready header and footer, and no pages of the default language', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'pl' });
    const { header, footer } = await zonesOf(d, id, 'pl');
    expect(header).toHaveLength(1);
    expect(footer).toHaveLength(1);
    expect(typesOf([...header, ...footer])).toEqual(expect.arrayContaining(['SiteHeader', 'SiteFooter']));
    expect((await d.pages.list(T, id)).filter((p) => p.locale === 'pl').map((p) => p.slug)).not.toContain('home');
  });
});

describe('turning the shop on for a site', () => {
  const T = 'tenant-b';
  const readyHeader = (data: PageData) => (data.content.find((n) => n.props.id === 'site-header')!.props.children as PageNode[]).find((n) => n.type === 'SiteHeader');
  const turnOn = (d: ReturnType<typeof createMockData>, id: string) => d.stores.update(T, id, { shopEnabled: true, catalogId: 'col-grocery' }, 'user-b');

  it('switches the cart on in the ready header of every language, which a site without a shop had off', async () => {
    const d = createMockData();
    await d.locales.add(T, 'site-b4', { locale: 'en', copyFrom: true });
    for (const locale of ['uk', 'en']) expect(readyHeader((await d.pages.getDraft(T, 'site-b4', 'home', locale)).data)!.props.showCart).toBe(false);
    await turnOn(d, 'site-b4');
    for (const locale of ['uk', 'en']) expect(readyHeader((await d.pages.getDraft(T, 'site-b4', 'home', locale)).data)!.props.showCart, locale).toBe(true);
  });

  it('starts a new site made with a shop from a template without one with the cart on', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'Blog shop', subdomain: 'blog-shop-cart', templateId: 'tpl-blog', shopEnabled: true, catalogId: 'col-grocery' } as never, 'user-b');
    expect(readyHeader((await d.pages.getDraft(T, s.id, 'home', 'uk')).data)!.props.showCart).toBe(true);
  });

  it('leaves a header built by hand as it is', async () => {
    const d = createMockData();
    const draft = await d.pages.getDraft(T, 'site-b4', 'home', 'uk');
    const old = { type: 'Stack', props: { id: 'site-header', as: 'header', direction: 'row', children: [{ type: 'Link', props: { id: 'logo', text: 'Old', href: '/' } }] } } as PageNode;
    await d.pages.saveDraft(T, 'site-b4', 'home', 'uk', { ...draft.data, content: draft.data.content.map((n) => (n.props.id === 'site-header' ? old : n)) }, 'editor', 'user-b');
    await turnOn(d, 'site-b4');
    const after = (await d.pages.getDraft(T, 'site-b4', 'home', 'uk')).data.content.find((n) => n.props.id === 'site-header');
    expect(after).toEqual(old);
  });

  it('keeps a cart the owner has already switched on, and touches nothing else of the header', async () => {
    const d = createMockData();
    const before = readyHeader((await d.pages.getDraft(T, 'site-b4', 'home', 'uk')).data)!.props;
    await turnOn(d, 'site-b4');
    const after = readyHeader((await d.pages.getDraft(T, 'site-b4', 'home', 'uk')).data)!.props;
    expect({ ...after, showCart: false }).toEqual({ ...before, showCart: false });
    await d.stores.update(T, 'site-b4', { shopEnabled: false }, 'user-b');
    expect(readyHeader((await d.pages.getDraft(T, 'site-b4', 'home', 'uk')).data)!.props.showCart).toBe(true);
  });
});

describe('a ready block outside its zone cannot come from a copy', () => {
  const T = 'tenant-a';
  const misplaced = (data: PageData) => ({ ...data, content: [...data.content, { type: 'SiteHeader', props: { id: 'stray' } } as PageNode] });

  it('is refused when it is saved in a page body', async () => {
    const d = createMockData();
    const draft = await d.pages.getDraft(T, 'store-a', 'home', 'uk');
    await expect(d.pages.saveDraft(T, 'store-a', 'home', 'uk', misplaced(draft.data), 'editor', 'user-a')).rejects.toThrow();
  });

  it('is not made by restoring a revision, duplicating a page or copying a language', async () => {
    const d = createMockData();
    const s = await d.stores.create(T, { name: 'Copy', subdomain: 'copy-zones', templateId: 'tpl-fashion' }, 'user-a');
    const strays = async (locale: string, slug: string) => {
      const data = (await d.pages.getDraft(T, s.id, slug, locale)).data;
      const found: string[] = [];
      walkNodes(data.content, (n, info) => {
        const part = n.type === 'SiteHeader' ? 'site-header' : n.type === 'SiteFooter' ? 'site-footer' : undefined;
        if (part && info.parent?.props.id !== part) found.push(`${n.type} in ${info.parent?.props.id ?? 'page'}`);
      });
      expect(validatePage(data).ok, `${locale}/${slug}`).toBe(true);
      return found;
    };
    const first = await d.pages.getDraft(T, s.id, 'home', 'uk');
    await d.pages.saveDraft(T, s.id, 'home', 'uk', { ...first.data, root: { props: { title: 'Changed' } } }, 'editor', 'user-a');
    const revisions = await d.pages.listRevisions(T, s.id, 'home', 'uk');
    await d.pages.restoreRevision(T, s.id, revisions.at(-1)!.id, 'user-a');
    expect(await strays('uk', 'home')).toEqual([]);

    const copy = await d.pages.duplicate(T, s.id, 'home', 'uk', 'user-a');
    expect(await strays('uk', copy.slug)).toEqual([]);

    await d.locales.add(T, s.id, { locale: 'en', copyFrom: true });
    for (const page of (await d.pages.list(T, s.id)).filter((p) => p.locale === 'en')) expect(await strays('en', page.slug), page.slug).toEqual([]);
  });
});

describe('the footer', () => {
  it('sticks to the bottom of a short page', () => {
    expect(siteFooter('©', []).props).toMatchObject({ margin: 'auto 0 0' });
  });
});
