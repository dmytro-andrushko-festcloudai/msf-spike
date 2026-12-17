import { LAYOUT_PARTS, layoutPartOf, type PageData, type PageNode } from '@msf/block-schema';
import { made } from './content-blocks';

/** The header and footer of a site: one copy that every page of it wears. A page stores its own blocks only. */
export interface SiteLayout {
  header: PageData['content'];
  footer: PageData['content'];
}

export interface NavLink {
  label: string;
  href: string;
}

export interface SiteHeaderOptions {
  /** The cart link; on for a shop, off for a site that sells nothing. */
  showCart?: boolean;
}

export interface SiteFooterOptions {
  /** The heading of the one column that holds the links. */
  columnTitle?: string;
}

/**
 * The ready header in its zone. The block draws the site name itself, from the site, so a rename follows. `autoHide` is
 * written because a zone without a value stays where the page puts it. On the home page the header lies over the opening
 * band with light text (every starting home page opens with a hero on the primary colour), turns solid after a little
 * scrolling and hides on the way down; the logo sits in the middle with the menu on both sides; other pages open with plain text, so there it keeps its own space.
 */
export function siteHeader(nav: NavLink[], { showCart = false }: SiteHeaderOptions = {}): PageNode {
  const { id, as } = LAYOUT_PARTS.header;
  return made('Stack', {
    id,
    as,
    direction: 'column',
    headerScroll: 'autoHide',
    children: [made('SiteHeader', { id: `${id}-block`, layout: 'split', overlay: 'home', items: nav.map(({ label, href }) => ({ label, href })), showCart })],
  });
}

/**
 * The ready footer in its zone: the links in one column and a line of small print. With `contacts`, the e-mail and
 * phone from the site's settings, which draw nothing until the owner sets them.
 */
export function siteFooter(copyright: string, nav: NavLink[], contacts = false, { columnTitle = 'Links' }: SiteFooterOptions = {}): PageNode {
  const { id, as } = LAYOUT_PARTS.footer;
  return made('Stack', {
    id,
    as,
    direction: 'column',
    margin: 'auto 0 0',
    children: [
      made('SiteFooter', {
        id: `${id}-block`,
        columns: nav.length > 0 ? [{ title: columnTitle, links: nav.map(({ label, href }) => ({ label, href })) }] : [],
        copyright,
        showContacts: contacts,
      }),
    ],
  });
}

const partOf = (node: PageNode) => layoutPartOf(node as { props: { id: string } });

export const layoutOf = (content: PageData['content']): SiteLayout => ({
  header: content.filter((node) => partOf(node) === 'header'),
  footer: content.filter((node) => partOf(node) === 'footer'),
});

export const bodyOf = (data: PageData): PageData => ({
  ...data,
  content: data.content.filter((node) => partOf(node) === undefined),
});

/** The page as it is shown: its own blocks between the site's header and footer. */
export function composePage(layout: SiteLayout, data: PageData): PageData {
  return structuredClone({ ...data, content: [...layout.header, ...bodyOf(data).content, ...layout.footer] });
}

/** What a site starts with where it has no header or footer of its own. */
export const defaultLayout = (name: string, year: number): SiteLayout => ({
  header: [siteHeader([])],
  footer: [siteFooter(`© ${year} ${name}`, [], true)],
});
