import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validatePage, type PageNode } from '@msf/block-schema';
import { composePage } from './layout';
import { createMockData } from './mock-data';

const node = (type: string, props: Record<string, unknown>) => ({ type, props }) as unknown as PageNode;
const links = (id: string, nav: { label: string; href: string }[]) => nav.map((l, i) => node('Link', { id: `${id}-link-${i + 1}`, text: l.label, href: l.href }));
const navStack = (id: string, nav: { label: string; href: string }[]) =>
  node('Stack', { id: `${id}-nav`, as: 'nav', direction: 'row', wrap: true, gap: '16px', children: links(id, nav) });

// The shapes the template factory wrote before the ready blocks.
const oldHeader = (name: string, nav: { label: string; href: string }[]) =>
  node('Stack', {
    id: 'site-header',
    as: 'header',
    direction: 'row',
    wrap: true,
    gap: '16px',
    padding: '16px 24px',
    horizontalAlign: 'space-between',
    verticalAlign: 'center',
    adaptive: { mobile: { direction: 'column', horizontalAlign: 'start' } },
    children: [node('Link', { id: 'site-header-logo', text: name, href: '/', customCss: 'font-size: 1.25rem; font-weight: 700;' }), navStack('site-header', nav)],
  });
const oldFooter = (copyright: string, nav: { label: string; href: string }[]) =>
  node('Stack', {
    id: 'site-footer',
    as: 'footer',
    direction: 'column',
    gap: '12px',
    padding: '32px 24px',
    margin: 'auto 0 0',
    children: [navStack('site-footer', nav), node('Text', { id: 'site-footer-copyright', text: copyright, variant: 'small' })],
  });

const FASHION_NAV = [
  { label: 'Головна', href: '/' }, // uk-input
  { label: 'Доставка та оплата', href: '/delivery' }, // uk-input
  { label: 'Контакти', href: '/contact' }, // uk-input
];
const BLOG_NAV = [{ label: 'Головна', href: '/' }]; // uk-input

type Raw = { stores: Record<string, { layouts: Record<string, { header: PageNode[]; footer: PageNode[] }> }> };

function legacyState(edit: (raw: Raw) => void) {
  const statePath = join(mkdtempSync(join(tmpdir(), 'tpl-layout-')), 'state.json');
  createMockData({ statePath });
  const raw = JSON.parse(readFileSync(statePath, 'utf8')) as Raw;
  const set = (id: string, header: PageNode[], footer: PageNode[], locale = 'uk') => (raw.stores[id]!.layouts[locale] = { header, footer });
  set('tpl-fashion', [oldHeader('Мода', FASHION_NAV)], [oldFooter('© 2026 Мода', FASHION_NAV)]); // uk-input
  set('tpl-blog', [oldHeader('Блог', BLOG_NAV)], [oldFooter('© 2026 Блог', BLOG_NAV)]); // uk-input
  edit(raw);
  writeFileSync(statePath, JSON.stringify(raw));
  return { statePath, data: () => createMockData({ statePath }) };
}

const template = async (d: ReturnType<typeof createMockData>, id: string) => (await d.stores.listTemplates()).find((t) => t.id === id)!;
const zoneOf = (nodes: PageNode[]) => nodes[0]!;
const blockIn = (zone: PageNode, type: string) => (zone.props.children as PageNode[]).find((n) => n.type === type)!;

describe('a template saved with the old header and footer', () => {
  it('gets the ready blocks with the same menu, a header that hides on scroll and the cart only for a shop', async () => {
    const { data } = legacyState(() => {});
    const d = data();
    const fashion = (await template(d, 'tpl-fashion')).layouts!.uk!;
    expect(zoneOf(fashion.header).props).toMatchObject({ id: 'site-header', as: 'header', headerScroll: 'autoHide' });
    expect(blockIn(zoneOf(fashion.header), 'SiteHeader').props).toMatchObject({ items: FASHION_NAV, showCart: true, showLanguageSwitcher: true });
    expect(blockIn(zoneOf(fashion.footer), 'SiteFooter').props).toMatchObject({ columns: [{ title: 'Сторінки', links: FASHION_NAV }], copyright: '© 2026 Мода' }); // uk-input
    expect(zoneOf(fashion.footer).props).toMatchObject({ id: 'site-footer', as: 'footer' });

    const blog = (await template(d, 'tpl-blog')).layouts!.uk!;
    expect(blockIn(zoneOf(blog.header), 'SiteHeader').props).toMatchObject({ items: BLOG_NAV, showCart: false });
  });

  it('migrates every language of the template', async () => {
    const { data } = legacyState((raw) => {
      raw.stores['tpl-fashion']!.layouts.en = { header: [oldHeader('Fashion', [{ label: 'Home', href: '/' }])], footer: [oldFooter('© 2026 Fashion', [])] };
    });
    const fashion = await template(data(), 'tpl-fashion');
    expect(Object.keys(fashion.layouts!)).toEqual(expect.arrayContaining(['uk', 'en']));
    expect(blockIn(zoneOf(fashion.layouts!.en!.header), 'SiteHeader').props).toMatchObject({ items: [{ label: 'Home', href: '/' }] });
    expect(blockIn(zoneOf(fashion.layouts!.en!.footer), 'SiteFooter').props).toMatchObject({ columns: [], copyright: '© 2026 Fashion' });
  });

  it('keeps at most twelve menu items and drops the ones the menu does not accept', async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({ label: `Item ${i}`, href: `/p${i}` }));
    const { data } = legacyState((raw) => {
      raw.stores['tpl-blog']!.layouts.uk!.header = [oldHeader('Блог', [{ label: 'Bad', href: '#top' }, ...many])]; // uk-input
    });
    const items = blockIn(zoneOf((await template(data(), 'tpl-blog')).layouts!.uk!.header), 'SiteHeader').props.items as { label: string }[];
    expect(items).toHaveLength(12);
    expect(items.map((i) => i.label)).not.toContain('Bad');
  });

  it('is left alone where the platform owner changed the header or footer', async () => {
    const edited = oldHeader('Блог', BLOG_NAV); // uk-input
    (edited.props as Record<string, unknown>).padding = '40px';
    const editedFooter = oldFooter('© 2026 Блог', BLOG_NAV); // uk-input
    (editedFooter.props.children as PageNode[]).pop();
    const { data } = legacyState((raw) => {
      raw.stores['tpl-blog']!.layouts.uk = { header: [edited], footer: [oldFooter('© 2026 Блог', BLOG_NAV)] }; // uk-input
      raw.stores['tpl-fashion']!.layouts.uk!.footer = [editedFooter];
    });
    const d = data();
    const blog = (await template(d, 'tpl-blog')).layouts!.uk!;
    expect(zoneOf(blog.header)).toEqual(edited);
    expect(blockIn(zoneOf(blog.footer), 'SiteFooter')).toBeTruthy();
    const fashion = (await template(d, 'tpl-fashion')).layouts!.uk!;
    expect(zoneOf(fashion.footer)).toEqual(editedFooter);
    expect(blockIn(zoneOf(fashion.header), 'SiteHeader')).toBeTruthy();
  });

  it('stays empty where it was empty', async () => {
    const { data } = legacyState((raw) => {
      raw.stores['tpl-empty']!.layouts.uk = { header: [], footer: [] };
    });
    expect((await template(data(), 'tpl-empty')).layouts!.uk).toEqual({ header: [], footer: [] });
  });

  it('does not change on a second load or when the blocks are already the ready ones', async () => {
    const { statePath, data } = legacyState(() => {});
    const first = await template(data(), 'tpl-fashion');
    const again = await template(createMockData({ statePath }), 'tpl-fashion');
    expect(again.layouts).toEqual(first.layouts);
    const seeded = await template(createMockData(), 'tpl-fashion');
    expect(seeded.layouts?.uk?.header).toEqual(first.layouts?.uk?.header);
  });

  it('composes into pages that pass validation', async () => {
    const { data } = legacyState(() => {});
    const layout = (await template(data(), 'tpl-fashion')).layouts!.uk!;
    const body = [node('Text', { id: 'body', text: 'Hi', variant: 'body' })];
    expect(validatePage(composePage(layout, { root: { props: { title: 'T' } }, content: body })).ok).toBe(true);
  });

  it('gives a new site a ready header that hides on scroll with the cart of the template kind', async () => {
    const d = legacyState(() => {}).data();
    const shop = await d.stores.create('tenant-a', { name: 'Shop', subdomain: 'mig-shop', templateId: 'tpl-fashion' }, 'user-a');
    const blog = await d.stores.create('tenant-a', { name: 'Blog', subdomain: 'mig-blog', templateId: 'tpl-blog' }, 'user-a');
    for (const [site, cart] of [[shop, true], [blog, false]] as const) {
      const home = await d.pages.getDraft('tenant-a', site.id, 'home', 'uk');
      const zone = home.data.content.find((n) => n.props.id === 'site-header')!;
      expect(zone.props).toMatchObject({ headerScroll: 'autoHide' });
      expect(blockIn(zone, 'SiteHeader').props).toMatchObject({ showCart: cart });
      expect(validatePage(home.data).ok).toBe(true);
    }
  });

  it('never touches a real site, and its owner still cannot see another tenant', async () => {
    const { statePath, data } = legacyState((raw) => {
      raw.stores['store-a']!.layouts.uk = { header: [oldHeader('Магазин A', FASHION_NAV)], footer: [oldFooter('© 2026 A', FASHION_NAV)] }; // uk-input
    });
    const d = data();
    const stored = () => (JSON.parse(readFileSync(statePath, 'utf8')) as Raw).stores['store-a']!.layouts.uk;
    const before = JSON.stringify(stored());
    await d.stores.create('tenant-a', { name: 'Other', subdomain: 'mig-other', templateId: 'tpl-fashion' }, 'user-a');
    expect(JSON.stringify(stored())).toBe(before);
    const home = await d.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
    expect(JSON.stringify(home.data.content.find((n) => n.props.id === 'site-header'))).toBe(JSON.stringify(oldHeader('Магазин A', FASHION_NAV))); // uk-input
    await expect(d.pages.getDraft('tenant-b', 'store-a', 'home', 'uk')).rejects.toThrow();
  });
});
