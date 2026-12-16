import { LAYOUT_PARTS, SITE_FOOTER_LIMITS, SITE_HEADER_LIMITS, blockDefinitions, type PageNode } from '@msf/block-schema';
import { isDeepStrictEqual } from 'node:util';
import { made } from './content-blocks';
import { siteFooter, siteHeader, type NavLink, type SiteLayout } from './layout';

// The header and footer that templates had before the ready blocks, as the factory built them. They stay here only to
// tell an untouched old one from one that the owner of the platform changed.
const oldLinks = (id: string, nav: NavLink[]) => nav.map((link, i) => made('Link', { id: `${id}-link-${i + 1}`, text: link.label, href: link.href }));

function oldHeader(name: string, nav: NavLink[]): PageNode {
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
      made('Stack', { id: `${id}-nav`, as: 'nav', direction: 'row', wrap: true, gap: '16px', children: oldLinks(id, nav) }),
    ],
  });
}

function oldFooter(copyright: string, nav: NavLink[], contacts: boolean): PageNode {
  const { id, as } = LAYOUT_PARTS.footer;
  return made('Stack', {
    id,
    as,
    direction: 'column',
    gap: '12px',
    padding: '32px 24px',
    margin: 'auto 0 0',
    children: [
      made('Stack', { id: `${id}-nav`, as: 'nav', direction: 'row', wrap: true, gap: '16px', children: oldLinks(id, nav) }),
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

// Fills in the defaults of the current schemas, so that a node stored before a default existed compares equal.
function canonical(node: PageNode): PageNode {
  const children = node.props.children;
  return made(node.type, { ...node.props, ...(Array.isArray(children) ? { children: (children as PageNode[]).map(canonical) } : {}) });
}

const childrenOf = (node: PageNode | undefined): PageNode[] => (Array.isArray(node?.props.children) ? (node!.props.children as PageNode[]) : []);

const linksOf = (nav: PageNode | undefined): NavLink[] =>
  childrenOf(nav).map((link) => ({ label: String(link.props.text), href: String(link.props.href) }));

// A link the current schema refuses cannot be rebuilt, so that header was not what the factory wrote.
const sameAs = (stored: PageNode, expected: () => PageNode) => {
  try {
    return isDeepStrictEqual(canonical(stored), expected());
  } catch {
    return false;
  }
};

const valid = (type: 'SiteHeader' | 'SiteFooter', link: NavLink) =>
  blockDefinitions[type].schema.safeParse(type === 'SiteHeader' ? { items: [link] } : { columns: [{ title: 'Links', links: [link] }] }).success;

const kept = (nav: NavLink[], type: 'SiteHeader' | 'SiteFooter', max: number) => nav.filter((link) => valid(type, link)).slice(0, max);

function upgradedHeader(header: SiteLayout['header'], showCart: boolean): PageNode | undefined {
  const [zone] = header;
  if (header.length !== 1 || !zone) return undefined;
  const [logo, nav] = childrenOf(zone);
  if (logo?.type !== 'Link') return undefined;
  const links = linksOf(nav);
  if (!sameAs(zone, () => oldHeader(String(logo.props.text), links))) return undefined;
  return siteHeader(kept(links, 'SiteHeader', SITE_HEADER_LIMITS.items), { showCart });
}

function upgradedFooter(footer: SiteLayout['footer']): PageNode | undefined {
  const [zone] = footer;
  if (footer.length !== 1 || !zone) return undefined;
  const parts = childrenOf(zone);
  const copyright = parts.at(-1);
  if (copyright?.type !== 'Text') return undefined;
  const links = linksOf(parts[0]);
  for (const contacts of [false, true]) {
    if (!sameAs(zone, () => oldFooter(String(copyright.props.text), links, contacts))) continue;
    return siteFooter(String(copyright.props.text), kept(links, 'SiteFooter', SITE_FOOTER_LIMITS.linksPerColumn), contacts, { columnTitle: 'Сторінки' }); // uk-input
  }
  return undefined;
}

/**
 * A template saved with the old hand-built header or footer gets the ready blocks, with the same menu. Only a part
 * that is still exactly what the old factory built is replaced; an empty or edited one stays as it is. Sites made
 * from a template before are never passed here.
 */
export function upgradeTemplateLayout(layout: SiteLayout, hasShop: boolean): void {
  const header = upgradedHeader(layout.header, hasShop);
  if (header) layout.header = [header];
  const footer = upgradedFooter(layout.footer);
  if (footer) layout.footer = [footer];
}
