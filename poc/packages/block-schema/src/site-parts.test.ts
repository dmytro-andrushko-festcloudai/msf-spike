import { describe, expect, it } from 'vitest';
import {
  HEADER_SCROLL_VALUES,
  SITE_FOOTER_LIMITS,
  SITE_HEADER_LIMITS,
  blockDefinitions,
  isHeaderScroll,
  listBlockMeta,
  validatePage,
  type PageNode,
} from './index';

const header = blockDefinitions.SiteHeader.schema;
const footer = blockDefinitions.SiteFooter.schema;

const LOGO = '/block-assets/placeholder-square.svg';
const UNSAFE = [
  'javascript:alert(1)',
  'data:text/html,x',
  '//evil.test',
  '/\\evil.test',
  'http://plain.test',
  'JaVaScRiPt:alert(1)',
  '/a b',
  '/a\tb',
  '/\t/evil.test',
  '/a\nb',
  '/a\u200bb',
  'https://@x',
  'https://',
  'https:///path',
  'HTTPS://x.test/a',
];

const menu = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `Page ${i}`, href: `/p${i}` }));
const links = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `Link ${i}`, href: `/l${i}` }));

const node = (type: string, props: Record<string, unknown> = {}, id = type.toLowerCase()): PageNode => ({ type, props: { id, ...props } }) as PageNode;
const zone = (part: 'header' | 'footer', children: PageNode[], props: Record<string, unknown> = {}): PageNode =>
  ({ type: 'Stack', props: { id: `site-${part}`, as: part, direction: 'row', children, ...props } }) as PageNode;
const page = (content: PageNode[]) => validatePage({ content, root: { props: { title: 'Home' } } });
const messages = (content: PageNode[]) => {
  const r = page(content);
  return r.ok ? [] : r.issues;
};

describe('the limits', () => {
  it('are one named place for the schema, the panel and the tests', () => {
    expect(SITE_HEADER_LIMITS).toMatchObject({ items: 12, label: 40, ctaLabel: 30, logoHeight: { min: 16, max: 96 } });
    expect(SITE_FOOTER_LIMITS).toMatchObject({ columns: 4, linksPerColumn: 8, social: 8, label: 40, about: 200, copyright: 120 });
  });
});

describe('HEADER_SCROLL_VALUES', () => {
  it('are the three choices and nothing else', () => {
    expect([...HEADER_SCROLL_VALUES]).toEqual(['static', 'sticky', 'autoHide']);
    expect(isHeaderScroll('sticky')).toBe(true);
    for (const bad of ['', 'fixed', 'STICKY', undefined, null, 1, {}]) expect(isHeaderScroll(bad)).toBe(false);
  });
});

describe('SiteHeader', () => {
  it('is a layout block that works with no props and with its own defaults', () => {
    const def = blockDefinitions.SiteHeader;
    expect(def.category).toBe('layout');
    expect(def.label).toBe('Site Header');
    expect(def.description).toMatch(/site header/i);
    expect(def.description).not.toMatch(/[^\x00-\u024f\u2000-\u206f]/);
    expect(header.safeParse({}).data).toMatchObject({ layout: 'classic', showCart: false, showLanguageSwitcher: true });
    expect(header.safeParse(def.defaults).success).toBe(true);
    expect(listBlockMeta().some((m) => m.type === 'SiteHeader')).toBe(true);
  });

  it('takes the layout, the logo, the menu, the switches and a button', () => {
    for (const layout of ['classic', 'centered', 'split', 'minimal']) expect(header.safeParse({ layout }).success).toBe(true);
    expect(header.safeParse({ layout: 'wide' }).success).toBe(false);
    expect(header.safeParse({ layout: 'Split' }).success).toBe(false);
    expect((header.parse({}) as { layout: string }).layout).toBe('classic');
    const full = {
      layout: 'centered',
      logoSrc: LOGO,
      logoAlt: 'Shop logo',
      logoHeight: 48,
      items: menu(3),
      showCart: true,
      showLanguageSwitcher: false,
      cta: { label: 'Contact us', href: '/contact' },
    };
    expect(header.safeParse(full).success).toBe(true);
  });

  it('puts the header over the first section only with a value from the closed lists, and is off by default', () => {
    expect(header.parse({})).toMatchObject({ overlay: 'off', textColor: 'light' });
    for (const overlay of ['off', 'home', 'all']) expect(header.safeParse({ overlay }).success, overlay).toBe(true);
    for (const textColor of ['light', 'dark']) expect(header.safeParse({ textColor }).success, textColor).toBe(true);
    for (const bad of ['on', 'ALL', 'fixed', 'absolute', '', true, 1, null, 'all; position: fixed']) expect(header.safeParse({ overlay: bad }).success, String(bad)).toBe(false);
    for (const bad of ['white', '#fff', 'red', '', 'Light', 1, null]) expect(header.safeParse({ textColor: bad }).success, String(bad)).toBe(false);
    expect(header.safeParse({ overlay: 'all', zIndex: 99 }).success).toBe(false);
    expect(header.safeParse({ overlay: 'all', position: 'fixed' }).success).toBe(false);
    expect(header.safeParse({ overlay: 'nope' }).error!.issues[0]!.message).toBe('Choose Off, Home page only or All pages');
    expect(header.safeParse({ textColor: 'nope' }).error!.issues[0]!.message).toBe('Choose Light or Dark');
    expect(page([zone('header', [node('SiteHeader', { overlay: 'sideways' })])]).ok).toBe(false);
    expect(page([zone('header', [node('SiteHeader', { overlay: 'home', textColor: 'dark' })])]).ok).toBe(true);
  });

  it('takes what the header does after scrolling from a closed list, solid by default', () => {
    expect(header.parse({})).toMatchObject({ afterScroll: 'solid' });
    for (const afterScroll of ['solid', 'transparent']) expect(header.safeParse({ afterScroll }).success, afterScroll).toBe(true);
    for (const bad of ['hidden', 'fixed', 'Solid', '', true, 1, null]) expect(header.safeParse({ afterScroll: bad }).success, String(bad)).toBe(false);
    expect(header.safeParse({ afterScroll: 'fade' }).success).toBe(true);
    expect(header.safeParse({ afterScroll: 'nope' }).error!.issues[0]!.message).toBe('Choose Becomes solid, Stays transparent or Fades out');
    expect(header.safeParse({ fadeColor: '#2e0102' }).success).toBe(true);
    expect(header.safeParse({ fadeColor: 'var(--color-primary-default)' }).success).toBe(true);
    expect((header.parse({}) as { fadeColor?: string }).fadeColor).toBeUndefined();
    for (const bad of ['red', 'url(https://evil.test/x)', '#2e0102; background: url(x)', 'var(--x)', 'linear-gradient(red, blue)', '', 3, null]) expect(header.safeParse({ fadeColor: bad }).success, String(bad)).toBe(false);
    expect(page([zone('header', [node('SiteHeader', { overlay: 'all', afterScroll: 'fade', fadeColor: 'red' })])]).ok).toBe(false);
    expect(page([zone('header', [node('SiteHeader', { overlay: 'all', afterScroll: 'fade', fadeColor: '#2e0102' })])]).ok).toBe(true);
    expect(page([zone('header', [node('SiteHeader', { overlay: 'all', afterScroll: 'sideways' })])]).ok).toBe(false);
    expect(page([zone('header', [node('SiteHeader', { overlay: 'all', afterScroll: 'transparent' })])]).ok).toBe(true);
  });

  it('limits the logo height to 16-96 and the logo to the media library', () => {
    for (const ok of [16, 48, 96]) expect(header.safeParse({ logoHeight: ok }).success, String(ok)).toBe(true);
    for (const bad of [15, 97, 40.5, '40']) expect(header.safeParse({ logoHeight: bad }).success, String(bad)).toBe(false);
    expect(header.safeParse({ logoSrc: 'https://evil.test/logo.png', logoAlt: 'x' }).success).toBe(false);
    expect(header.safeParse({ logoSrc: '/uploads/logo.svg', logoAlt: 'x' }).success).toBe(false);
  });

  it('allows 12 menu items and refuses the 13th, in words a shop owner understands', () => {
    expect(header.safeParse({ items: menu(12) }).success).toBe(true);
    const r = header.safeParse({ items: menu(13) });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]!.message).toBe('You can add up to 12 menu items');
  });

  it('keeps labels within 40 characters and the button within 30, and refuses empty ones', () => {
    expect(header.safeParse({ items: [{ label: 'x'.repeat(40), href: '/a' }] }).success).toBe(true);
    expect(header.safeParse({ items: [{ label: 'x'.repeat(41), href: '/a' }] }).success).toBe(false);
    expect(header.safeParse({ items: [{ label: '', href: '/a' }] }).success).toBe(false);
    expect(header.safeParse({ cta: { label: 'x'.repeat(30), href: '/a' } }).success).toBe(true);
    expect(header.safeParse({ cta: { label: 'x'.repeat(31), href: '/a' } }).success).toBe(false);
    expect(header.safeParse({ cta: { label: '', href: '/a' } }).success).toBe(false);
  });

  it.each(UNSAFE)('refuses the unsafe address %j in a menu item and in the button', (href) => {
    expect(header.safeParse({ items: [{ label: 'a', href }] }).success).toBe(false);
    expect(header.safeParse({ cta: { label: 'a', href } }).success).toBe(false);
  });

  it('says in plain language why an address is refused', () => {
    const r = header.safeParse({ items: [{ label: 'a', href: 'javascript:alert(1)' }] });
    expect(r.error!.issues[0]!.message).toBe('This address cannot be used. Use a page of your site or a web address starting with https://');
  });

  it('makes the button a plain link: an address is required and no action is accepted', () => {
    expect(header.safeParse({ cta: { label: 'Open', href: '/a', newTab: true } }).success).toBe(true);
    const missing = header.safeParse({ cta: { label: 'Open' } });
    expect(missing.success).toBe(false);
    expect(missing.error!.issues[0]!.message).toBe('Choose a page or an address');
    for (const action of ['invoke', 'addToCart', 'toggleWishlist', 'submit', 'eval']) {
      expect(header.safeParse({ cta: { label: 'x', href: '/a', action } }).success, action).toBe(false);
    }
    expect(header.safeParse({ cta: { label: 'Open', target: 'popup', method: 'open' } }).success).toBe(false);
    expect(header.safeParse({ cta: { label: 'x', href: '/a', onclick: 'x()' } }).success).toBe(false);
  });

  it('refuses unknown keys on the block and on every item', () => {
    expect(header.safeParse({ nope: 1 }).success).toBe(false);
    expect(header.safeParse({ items: [{ label: 'a', href: '/a', target: '_top' }] }).success).toBe(false);
    expect(header.safeParse({ html: '<b>x</b>' }).success).toBe(false);
    expect(header.safeParse({ children: [] }).success).toBe(false);
  });
});

describe('SiteFooter', () => {
  it('is a layout block that works with no props and with its own defaults', () => {
    const def = blockDefinitions.SiteFooter;
    expect(def.category).toBe('layout');
    expect(def.label).toBe('Site Footer');
    expect(def.description).not.toMatch(/[^\x00-\u024f\u2000-\u206f]/);
    expect(footer.safeParse({}).data).toMatchObject({ layout: 'columns', showContacts: true, showLanguageSwitcher: true });
    expect(footer.safeParse(def.defaults).success).toBe(true);
  });

  it('takes the layout, a description, columns, social links and a copyright', () => {
    for (const layout of ['columns', 'simple', 'wide']) expect(footer.safeParse({ layout }).success).toBe(true);
    expect(footer.safeParse({ layout: 'grid' }).success).toBe(false);
    expect((footer.safeParse({}).data as { layout: string }).layout).toBe('columns');
    const full = {
      layout: 'columns',
      logoSrc: LOGO,
      logoAlt: 'Shop logo',
      about: 'Handmade ceramics.',
      columns: [{ title: 'Shop', links: links(2) }],
      social: [{ icon: 'instagram', href: 'https://instagram.com/shop' }],
      copyright: '2026 Shop',
      showContacts: false,
      showLanguageSwitcher: false,
    };
    expect(footer.safeParse(full).success).toBe(true);
  });

  it('allows 4 columns of 8 links and 8 social links, and no more', () => {
    const column = { title: 'Shop', links: links(8) };
    expect(footer.safeParse({ columns: [column, column, column, column] }).success).toBe(true);
    const tooMany = footer.safeParse({ columns: [column, column, column, column, column] });
    expect(tooMany.error!.issues[0]!.message).toBe('You can add up to 4 columns');
    const tooLong = footer.safeParse({ columns: [{ title: 'Shop', links: links(9) }] });
    expect(tooLong.error!.issues[0]!.message).toBe('You can add up to 8 links in a column');
    const icon = { icon: 'facebook', href: 'https://facebook.com/shop' };
    expect(footer.safeParse({ social: Array.from({ length: 8 }, () => icon) }).success).toBe(true);
    expect(footer.safeParse({ social: Array.from({ length: 9 }, () => icon) }).error!.issues[0]!.message).toBe('You can add up to 8 social links');
  });

  it('limits the texts: description 200, copyright 120, titles and labels 40', () => {
    expect(footer.safeParse({ about: 'x'.repeat(200) }).success).toBe(true);
    expect(footer.safeParse({ about: 'x'.repeat(201) }).success).toBe(false);
    expect(footer.safeParse({ copyright: 'x'.repeat(120) }).success).toBe(true);
    expect(footer.safeParse({ copyright: 'x'.repeat(121) }).success).toBe(false);
    expect(footer.safeParse({ columns: [{ title: 'x'.repeat(41), links: [] }] }).success).toBe(false);
    expect(footer.safeParse({ columns: [{ title: 'Shop', links: [{ label: 'x'.repeat(41), href: '/a' }] }] }).success).toBe(false);
  });

  it.each(UNSAFE)('refuses the unsafe address %j in a column link', (href) => {
    expect(footer.safeParse({ columns: [{ title: 'Shop', links: [{ label: 'a', href }] }] }).success).toBe(false);
  });

  it.each(UNSAFE)('refuses the unsafe address %j in a social link', (href) => {
    expect(footer.safeParse({ social: [{ icon: 'instagram', href }] }).success).toBe(false);
  });

  it('takes social links only over https and only from the closed list of icons', () => {
    expect(footer.safeParse({ social: [{ icon: 'tiktok', href: 'https://tiktok.com/@shop' }] }).success).toBe(true);
    for (const href of ['/instagram', '#top', 'http://instagram.com/shop']) {
      expect(footer.safeParse({ social: [{ icon: 'instagram', href }] }).success, href).toBe(false);
    }
    expect(footer.safeParse({ social: [{ icon: 'instagram', href: '/instagram' }] }).error!.issues[0]!.message).toBe(
      'Social links must start with https://',
    );
    for (const icon of ['cart', 'user', 'mail', 'myspace', '']) {
      expect(footer.safeParse({ social: [{ icon, href: 'https://x.test/a' }] }).success, icon).toBe(false);
    }
  });

  it('takes up to 4 legal links with the same checks as the column links', () => {
    const legal = (n: number) => Array.from({ length: n }, (_, i) => ({ label: `Terms ${i}`, href: `/terms-${i}` }));
    expect(footer.safeParse({ layout: 'wide', legalLinks: legal(4) }).success).toBe(true);
    expect(footer.safeParse({ layout: 'wide', legalLinks: legal(5) }).error!.issues[0]!.message).toBe('You can add up to 4 legal links');
    expect(footer.safeParse({ legalLinks: [{ label: 'Privacy', href: 'https://example.com/privacy' }] }).success).toBe(true);
    expect(footer.safeParse({ legalLinks: [{ label: 'x'.repeat(41), href: '/a' }] }).success).toBe(false);
    expect(footer.safeParse({ legalLinks: [{ label: ' ', href: '/a' }] }).success).toBe(false);
    expect(footer.safeParse({ legalLinks: [{ label: 'a', href: '/a', extra: 1 }] }).success).toBe(false);
    expect(footer.safeParse({ legalLinks: [{ label: 'a', href: 'http://example.com' }] }).success).toBe(false);
    expect(footer.safeParse({ legalLinks: [{ label: 'a', href: '#top' }] }).success).toBe(false);
  });

  it.each(UNSAFE)('refuses the unsafe address %j in a legal link', (href) => {
    expect(footer.safeParse({ legalLinks: [{ label: 'a', href }] }).success).toBe(false);
  });

  it('has a wide example that the schema accepts', () => {
    const examples = blockDefinitions.SiteFooter.examples as Record<string, unknown>[];
    const wide = examples.find((e) => e.layout === 'wide')!;
    expect(wide).toBeTruthy();
    expect(footer.safeParse(wide).success).toBe(true);
    expect((wide.legalLinks as unknown[]).length).toBeGreaterThan(0);
    expect(blockDefinitions.SiteFooter.description).toMatch(/wide/);
    expect(blockDefinitions.SiteFooter.description).toMatch(/legalLinks/);
  });

  it('refuses unknown keys', () => {
    expect(footer.safeParse({ nope: 1 }).success).toBe(false);
    expect(footer.safeParse({ columns: [{ title: 'a', links: [], extra: 1 }] }).success).toBe(false);
    expect(footer.safeParse({ social: [{ icon: 'instagram', href: 'https://x.test/a', rel: 'me' }] }).success).toBe(false);
  });
});

describe('headerScroll on the site header zone', () => {
  it('accepts the three values on the header zone', () => {
    for (const value of HEADER_SCROLL_VALUES) expect(messages([zone('header', [], { headerScroll: value })]), value).toEqual([]);
  });

  it('refuses an unknown value', () => {
    for (const value of ['fixed', 'STICKY', true, 1]) expect(page([zone('header', [], { headerScroll: value })]).ok, String(value)).toBe(false);
  });

  it('refuses it on any other block, with the path and a plain message', () => {
    const issues = messages([zone('header', []), node('Stack', { children: [], headerScroll: 'sticky' }, 'hero')]);
    expect(issues).toEqual([{ path: 'content.1.props.headerScroll', message: 'Scrolling behaviour can only be set on the site header' }]);
    const footerIssues = messages([zone('footer', [], { headerScroll: 'sticky' })]);
    expect(footerIssues.map((i) => i.message)).toEqual(['Scrolling behaviour can only be set on the site header']);
    expect(page([node('Text', { text: 'x', headerScroll: 'sticky' }, 't')]).ok).toBe(false);
  });
});

describe('SiteHeader and SiteFooter stay in their own zone', () => {
  it('accepts a header block in the header zone and a footer block in the footer zone', () => {
    expect(messages([zone('header', [node('SiteHeader')]), zone('footer', [node('SiteFooter')])])).toEqual([]);
  });

  it('refuses a header block on the page, in the footer zone and deeper in the header', () => {
    const msg = 'The site header block can only be placed directly in the site header';
    expect(messages([node('SiteHeader')])).toEqual([{ path: 'content.0.props.id', message: msg }]);
    expect(messages([zone('footer', [node('SiteHeader')])])).toEqual([{ path: 'content.0.props.children.0.props.id', message: msg }]);
    const box = node('Stack', { children: [node('SiteHeader')] }, 'box');
    expect(messages([node('Stack', { children: [box] }, 'page')]).map((i) => i.message)).toEqual([msg]);
    expect(messages([zone('header', [box])]).map((i) => i.message)).toEqual([msg]);
  });

  it('refuses a footer block on the page, in the header zone and deeper in the footer', () => {
    const msg = 'The site footer block can only be placed directly in the site footer';
    expect(messages([node('SiteFooter')]).map((i) => i.message)).toEqual([msg]);
    expect(messages([zone('header', [node('SiteFooter')])]).map((i) => i.message)).toEqual([msg]);
    const box = node('Stack', { children: [node('SiteFooter')] }, 'box');
    expect(messages([zone('footer', [box])]).map((i) => i.message)).toEqual([msg]);
  });

  it('refuses a second header block in the zone and names it', () => {
    const issues = messages([zone('header', [node('SiteHeader', {}, 'a'), node('SiteHeader', {}, 'b')])]);
    expect(issues).toEqual([{ path: 'content.0.props.children.1.props.id', message: 'The site header can have only one header block' }]);
  });

  it('refuses a second footer block in the zone', () => {
    const issues = messages([zone('footer', [node('SiteFooter', {}, 'a'), node('SiteFooter', {}, 'b')])]);
    expect(issues.map((i) => i.message)).toEqual(['The site footer can have only one footer block']);
  });

  it('keeps a hand-built zone valid: no ready block is required', () => {
    const handBuilt = zone('header', [node('Link', { text: 'Home', href: '/' }, 'l'), node('Icon', { icon: 'cart', ariaLabel: 'Cart', href: '/cart' }, 'i')], { headerScroll: 'autoHide' });
    expect(messages([handBuilt, zone('footer', [node('Text', { text: 'Footer' }, 't')])])).toEqual([]);
  });

  it('keeps a header block valid next to a promo container in the same zone', () => {
    const promo = node('Stack', { children: [node('Text', { text: 'Free delivery' }, 'promo-text')] }, 'promo');
    expect(messages([zone('header', [promo, node('SiteHeader')], { direction: 'column', headerScroll: 'sticky' })])).toEqual([]);
    expect(messages([zone('header', [node('SiteHeader'), promo], { direction: 'column' })])).toEqual([]);
  });

  it('refuses a block with unknown keys through the page too', () => {
    expect(page([zone('header', [node('SiteHeader', { script: 'x' })])]).ok).toBe(false);
  });
});

describe('the logo needs a description', () => {
  it('asks for it next to the field when a picture is chosen', () => {
    const issues = messages([zone('header', [node('SiteHeader', { logoSrc: LOGO })])]);
    expect(issues).toEqual([{ path: 'content.0.props.children.0.props.logoAlt', message: 'Describe the logo for screen readers' }]);
    expect(messages([zone('header', [node('SiteHeader', { logoSrc: LOGO, logoAlt: '  ' })])]).map((i) => i.message)).toEqual(['Describe the logo for screen readers']);
    expect(messages([zone('footer', [node('SiteFooter', { logoSrc: LOGO })])]).map((i) => i.message)).toEqual(['Describe the logo for screen readers']);
    expect(messages([zone('header', [node('SiteHeader', { logoSrc: LOGO, logoAlt: 'Shop' })])])).toEqual([]);
    expect(messages([zone('header', [node('SiteHeader')])])).toEqual([]);
  });
});

describe('blank labels', () => {
  const BLANK = ['', ' ', '   ', '\u200b', ' \u200b\u00a0 ', '\u2060', '\ufeff', '\u3164'];
  it.each(BLANK)('refuses the blank text %j in a menu item, a footer link, a column title and the button', (label) => {
    expect(header.safeParse({ items: [{ label, href: '/a' }] }).success).toBe(false);
    expect(header.safeParse({ cta: { label, href: '/a' } }).success).toBe(false);
    expect(footer.safeParse({ columns: [{ title: 'Shop', links: [{ label, href: '/a' }] }] }).success).toBe(false);
    expect(footer.safeParse({ columns: [{ title: label, links: [] }] }).success).toBe(false);
  });

  it('trims the text it keeps', () => {
    expect((header.parse({ items: [{ label: '  Shop  ', href: '/a' }] }) as { items: { label: string }[] }).items[0]!.label).toBe('Shop');
    expect((header.parse({ cta: { label: ' Buy ', href: '/a' } }) as { cta: { label: string } }).cta.label).toBe('Buy');
  });
});

describe('custom styles that would cut off the menu panel of the header', () => {
  const issues = (zoneProps: Record<string, unknown>, headerProps: Record<string, unknown> = {}) =>
    page([zone('header', [node('SiteHeader', { items: menu(1), ...headerProps })], zoneProps)]);

  it.each(['& { overflow: hidden }', '& { overflow-x: clip }', '& { overflow-y: auto }', '& { overflow: scroll }'])('refuses %s on the header container and on the header block', (customCss) => {
    const onZone = issues({ customCss });
    expect(onZone.ok).toBe(false);
    expect(JSON.stringify(onZone)).toContain('cut off the menu');
    const onBlock = issues({}, { customCss });
    expect(onBlock.ok).toBe(false);
    expect(JSON.stringify(onBlock)).toContain('cut off the menu');
  });

  it('refuses it for a header made by hand too, since a sticky header breaks the same way', () => {
    expect(page([zone('header', [], { customCss: '& { overflow: hidden }' })]).ok).toBe(false);
  });

  it.each(['& { position: sticky }', '& { position: relative }', '& { position: absolute }', '& { color: red; position: sticky }'])('refuses %s on the header container, with a plain message', (customCss) => {
    const refused = issues({ customCss });
    expect(refused.ok).toBe(false);
    expect(JSON.stringify(refused)).toContain('When scrolling');
    expect(page([zone('header', [], { customCss })]).ok).toBe(false);
  });

  it.each(['& { position: static }', '& { position: relative }', '& { position: fixed }', '& { color: red; position: sticky }'])('refuses %s on the header block, so it cannot undo the header over the first section', (customCss) => {
    const refused = issues({}, { overlay: 'all', customCss });
    expect(refused.ok).toBe(false);
    expect(JSON.stringify(refused)).toMatch(/position/);
  });

  it('allows overflow visible, other styles on the header, and overflow on other containers', () => {
    expect(issues({ customCss: '& { overflow: visible }' }).ok).toBe(true);
    expect(issues({ customCss: '& { color: red }' }).ok).toBe(true);
    expect(issues({}, { customCss: '& { color: red }' }).ok).toBe(true);
    expect(page([node('Stack', { children: [], customCss: '& { overflow: hidden }' })]).ok).toBe(true);
  });
});
