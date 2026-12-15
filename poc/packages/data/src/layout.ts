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

const links = (id: string, nav: NavLink[]) => nav.map((link, i) => made('Link', { id: `${id}-link-${i + 1}`, text: link.label, href: link.href }));

/** A row with the site name on the left and its links on the right; the links stack under the name on a phone. */
export function siteHeader(name: string, nav: NavLink[]): PageNode {
  const { id, as } = LAYOUT_PARTS.header;
  return made('Stack', {
    id,
    as,
    direction: 'row',
    wrap: true,
    gap: '16px',
    padding: '16px 24px',
    horizontalAlign: 'space-between',
    verticalAlign: 'center',
    adaptive: { mobile: { direction: 'column', horizontalAlign: 'start' } },
    children: [
      made('Link', { id: `${id}-logo`, text: name, href: '/', customCss: 'font-size: 1.25rem; font-weight: 700;' }),
      made('Stack', { id: `${id}-nav`, as: 'nav', direction: 'row', wrap: true, gap: '16px', children: links(id, nav) }),
    ],
  });
}

/**
 * Links and a line of small print. With `contacts`, a row for the site's e-mail and phone from its settings, which
 * draws nothing until the owner sets them.
 */
export function siteFooter(copyright: string, nav: NavLink[], contacts = false): PageNode {
  const { id, as } = LAYOUT_PARTS.footer;
  return made('Stack', {
    id,
    as,
    direction: 'column',
    gap: '12px',
    padding: '32px 24px',
    margin: 'auto 0 0',
    children: [
      made('Stack', { id: `${id}-nav`, as: 'nav', direction: 'row', wrap: true, gap: '16px', children: links(id, nav) }),
      ...(contacts
        ? [
            made('Stack', {
              id: `${id}-contacts`,
              direction: 'row',
              wrap: true,
              gap: '16px',
              children: [
                made('Text', { id: `${id}-email`, text: 'name@example.com', source: 'site.email', variant: 'small' }),
                made('Text', { id: `${id}-phone`, text: '+380 00 000 0000', source: 'site.phone', variant: 'small' }),
              ],
            }),
          ]
        : []),
      made('Text', { id: `${id}-copyright`, text: copyright, variant: 'small' }),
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
  header: [siteHeader(name, [])],
  footer: [siteFooter(`© ${year} ${name}`, [], true)],
});
