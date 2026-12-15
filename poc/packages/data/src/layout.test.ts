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

  it('are valid pages made of primitives only', () => {
    const data = page([siteHeader('Grain', nav), text('body'), siteFooter('© 2026 Grain', nav)]);
    expect(validatePage(data).ok).toBe(true);
    expect(new Set(typesOf([siteHeader('Grain', nav), siteFooter('© 2026 Grain', nav)]))).toEqual(new Set(['Stack', 'Link', 'Text']));
  });

  it('carry the links in a nav and the name as a link home', () => {
    const header = siteHeader('Grain', nav);
    const links: { text: unknown; href: unknown }[] = [];
    walkNodes([header], (n) => n.type === 'Link' && links.push(n.props as never));
    expect(links.map((l) => [l.text, l.href])).toEqual([['Grain', '/'], ['Shop', '/catalog'], ['About', '/about']]);
  });

  it('are told apart from the body by their reserved ids, not by a type', () => {
    const data = page([siteHeader('Grain', nav), text('body'), siteFooter('©', nav)]);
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

  it('start with the site name and the year in the default layout', () => {
    const { header, footer } = defaultLayout('Grain', 2026);
    expect(JSON.stringify(header)).toContain('Grain');
    expect(JSON.stringify(footer)).toContain('© 2026 Grain');
  });

  it('give a new footer a row for the site e-mail and phone, which stay out of footers made without it', () => {
    const sources = (nodes: unknown) => [...JSON.stringify(nodes).matchAll(/"source":"(site\.[a-z]+)"/g)].map((m) => m[1]);
    expect(sources(defaultLayout('Grain', 2026).footer)).toEqual(['site.email', 'site.phone']);
    expect(sources(siteFooter('©', []))).toEqual([]);
    expect(validateTree(defaultLayout('Grain', 2026).footer)).toEqual([]);
  });

  it('leave the footers of seeded sites as they were', async () => {
    const home = await createMockData().pages.getPublished('store-a', '', 'uk');
    expect(JSON.stringify(home!.data.content)).not.toContain('site.email');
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

describe('the footer', () => {
  it('sticks to the bottom of a short page', () => {
    expect(siteFooter('©', []).props).toMatchObject({ margin: 'auto 0 0' });
  });
});
