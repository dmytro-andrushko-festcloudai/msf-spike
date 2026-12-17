import { z } from 'zod';
import { BASE } from './base-blocks';
import type { BlockDefinition } from './blocks';
import type { LayoutPart } from './layout-parts';
import { ColorValue } from './layout';
import { hasUserInfo, isSafeHrefValue } from './href';
import { MediaUrl } from './media-url';
import { blockSchema } from './props';

export const SITE_PART_TYPES = ['SiteHeader', 'SiteFooter'] as const;
export type SitePartType = (typeof SITE_PART_TYPES)[number];

/** The one zone each ready block may stand in: the tree rules refuse it elsewhere, and the palette offers it there only. */
export const SITE_PART_ZONE: Record<SitePartType, LayoutPart> = { SiteHeader: 'header', SiteFooter: 'footer' };

export const SITE_HEADER_LIMITS = {
  items: 12,
  label: 40,
  ctaLabel: 30,
  logoAlt: 200,
  logoHeight: { min: 16, max: 96, default: 40 },
} as const;

export const SITE_FOOTER_LIMITS = {
  columns: 4,
  linksPerColumn: 8,
  social: 8,
  legalLinks: 4,
  label: 40,
  about: 200,
  copyright: 120,
  logoAlt: 200,
} as const;

/** How the header behaves when the page scrolls. It belongs to the zone, so a hand-built header has it too. Absent means `static`, so existing sites keep their look; new sites and templates write `sticky`. */
export const HEADER_SCROLL_VALUES = ['static', 'sticky', 'autoHide'] as const;
export type HeaderScroll = (typeof HEADER_SCROLL_VALUES)[number];

export const isHeaderScroll = (value: unknown): value is HeaderScroll => (HEADER_SCROLL_VALUES as readonly unknown[]).includes(value);

/** The social networks the footer can link to; a subset of the icon list. */
export const SOCIAL_ICONS = ['instagram', 'tiktok', 'facebook', 'linkedin'] as const;

const ADDRESS_MESSAGE = 'This address cannot be used. Use a page of your site or a web address starting with https://';

/** A page of the site or an https address; anchors are not offered because the header is on every page. */
const SiteHref = z
  .string({ message: 'Choose a page or an address' })
  .refine((value) => (value.startsWith('/') || value.startsWith('https://')) && isSafeHrefValue(value) && !hasUserInfo(value), { message: ADDRESS_MESSAGE })
  .describe('A page of the site ("/about") or an "https://" address');

const SocialHref = z
  .string()
  .refine((value) => value.startsWith('https://') && isSafeHrefValue(value) && !hasUserInfo(value), { message: 'Social links must start with https://' })
  .describe('Profile address, "https://"');

// Spaces, zero-width and other invisible characters count as nothing.
const INVISIBLE = /[\s\u00ad\u034f\u061c\u115f\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/gu;

const label = (max: number) =>
  z
    .string()
    .trim()
    .refine((value) => value.replace(INVISIBLE, '') !== '', { message: 'Write the text' })
    .refine((value) => value.length <= max, { message: `Use up to ${max} characters` });

const Logo = {
  logoSrc: MediaUrl.optional(),
  logoAlt: z.string().max(200).optional(),
};

const NavLink = z.strictObject({ label: label(SITE_HEADER_LIMITS.label), href: SiteHref });

// A plain link: the header is on every page, so a button that controls another block would break the pages that lack it.
const HeaderButton = z.strictObject({
  label: label(SITE_HEADER_LIMITS.ctaLabel),
  href: SiteHref,
  newTab: z.boolean().optional(),
});

const SiteHeaderSchema = blockSchema(
  {
    layout: z.enum(['classic', 'centered', 'split', 'minimal']).default('classic'),
    ...Logo,
    logoHeight: z
      .number()
      .int({ message: 'Logo height: a whole number from 16 to 96' })
      .min(SITE_HEADER_LIMITS.logoHeight.min, { message: 'Logo height: a whole number from 16 to 96' })
      .max(SITE_HEADER_LIMITS.logoHeight.max, { message: 'Logo height: a whole number from 16 to 96' })
      .default(SITE_HEADER_LIMITS.logoHeight.default),
    items: z.array(NavLink).max(SITE_HEADER_LIMITS.items, { message: `You can add up to ${SITE_HEADER_LIMITS.items} menu items` }).default([]),
    showCart: z.boolean().default(false),
    showLanguageSwitcher: z.boolean().default(true),
    cta: HeaderButton.optional(),
    overlay: z.enum(['off', 'home', 'all'], { message: 'Choose Off, Home page only or All pages' }).default('off'),
    textColor: z.enum(['light', 'dark'], { message: 'Choose Light or Dark' }).default('light'),
    afterScroll: z.enum(['solid', 'transparent', 'fade'], { message: 'Choose Becomes solid, Stays transparent or Fades out' }).default('solid'),
    fadeColor: ColorValue.optional(),
  },
  BASE,
);

const FooterColumn = z.strictObject({
  title: label(SITE_FOOTER_LIMITS.label),
  links: z.array(NavLink).max(SITE_FOOTER_LIMITS.linksPerColumn, { message: `You can add up to ${SITE_FOOTER_LIMITS.linksPerColumn} links in a column` }),
});

const SocialLink = z.strictObject({
  icon: z.enum(SOCIAL_ICONS, { message: 'Choose a social network from the list' }),
  href: SocialHref,
});

const SiteFooterSchema = blockSchema(
  {
    layout: z.enum(['columns', 'simple', 'wide']).default('columns'),
    ...Logo,
    about: z.string().max(SITE_FOOTER_LIMITS.about, { message: `Use up to ${SITE_FOOTER_LIMITS.about} characters` }).optional(),
    columns: z.array(FooterColumn).max(SITE_FOOTER_LIMITS.columns, { message: `You can add up to ${SITE_FOOTER_LIMITS.columns} columns` }).default([]),
    social: z.array(SocialLink).max(SITE_FOOTER_LIMITS.social, { message: `You can add up to ${SITE_FOOTER_LIMITS.social} social links` }).default([]),
    legalLinks: z.array(NavLink).max(SITE_FOOTER_LIMITS.legalLinks, { message: `You can add up to ${SITE_FOOTER_LIMITS.legalLinks} legal links` }).optional(),
    copyright: z.string().max(SITE_FOOTER_LIMITS.copyright, { message: `Use up to ${SITE_FOOTER_LIMITS.copyright} characters` }).optional(),
    showContacts: z.boolean().default(true),
    showLanguageSwitcher: z.boolean().default(true),
  },
  BASE,
);

type Def = Omit<BlockDefinition, 'type'> & { type: SitePartType };
const def = (d: Def) => d as unknown as BlockDefinition;

export const sitePartDefinitions: Record<SitePartType, BlockDefinition> = {
  SiteHeader: def({
    type: 'SiteHeader',
    label: 'Site Header',
    category: 'layout',
    description:
      'The ready site header: the logo (a library picture with a description, or the site name when there is none), a menu of up to 12 links, a language switcher, an optional cart and one button. layout is classic (logo left, menu beside it), centered (logo in the middle, menu under it), split (logo in the middle, the menu on both sides of it: the first half of the links on the left, the rest on the right, the language switcher at the far left and the cart and the button at the far right) or minimal (the menu is always behind a menu button); on a tablet and a phone the menu turns into a menu button by itself. The logo always links to the home page of the current language. Place it only inside the site header container (id site-header), one per site; that container has headerScroll (static, sticky or autoHide) for how the header behaves when the page scrolls. overlay puts the header over the first section instead of above it: off (default), home (only on the home page) or all; the header is then transparent at the top and turns solid after a small scroll, and textColor (light for dark pictures, dark for light ones) sets the colour of its text and icons while it is transparent; afterScroll is solid (default: it gets its normal fill once the page is scrolled), transparent (it stays transparent, only for a dark picture) or fade (a soft gradient of fadeColor, a theme colour or hex, fading out downwards keeps the menu readable over any content; fadeColor defaults to the text colour of the theme when textColor is light and to the background when dark); in the other two modes the header gets a small shadow once the page is scrolled, in fade it does not. showLanguageSwitcher and showCart switch the parts off; the cart is off by default. Menu and button addresses are pages of the site or https addresses.',
    schema: SiteHeaderSchema,
    defaults: { layout: 'classic', logoHeight: 40, items: [{ label: 'Home', href: '/' }], showCart: false, showLanguageSwitcher: true, overlay: 'off', textColor: 'light', afterScroll: 'solid' },
    examples: [
      {
        layout: 'classic',
        logoHeight: 40,
        items: [
          { label: 'Shop', href: '/catalog' },
          { label: 'About', href: '/about' },
          { label: 'Contact', href: '/contact' },
        ],
        showCart: true,
        showLanguageSwitcher: true,
        cta: { label: 'Order now', href: '/catalog' },
      },
      {
        layout: 'centered',
        logoHeight: 40,
        items: [
          { label: 'Shop', href: '/catalog' },
          { label: 'About', href: '/about' },
          { label: 'Contact', href: '/contact' },
        ],
        showCart: true,
        showLanguageSwitcher: true,
      },
      {
        layout: 'split',
        logoHeight: 40,
        items: [
          { label: 'Shop', href: '/catalog' },
          { label: 'Delivery', href: '/delivery' },
          { label: 'About', href: '/about' },
          { label: 'Contact', href: '/contact' },
        ],
        showCart: true,
        showLanguageSwitcher: true,
        cta: { label: 'Order now', href: '/catalog' },
      },
      {
        layout: 'split',
        logoHeight: 40,
        items: [
          { label: 'Shop', href: '/catalog' },
          { label: 'Delivery', href: '/delivery' },
          { label: 'About', href: '/about' },
          { label: 'Contact', href: '/contact' },
        ],
        showCart: true,
        showLanguageSwitcher: true,
        cta: { label: 'Order now', href: '/catalog' },
      },
      {
        layout: 'minimal',
        logoHeight: 40,
        items: [
          { label: 'Shop', href: '/catalog' },
          { label: 'About', href: '/about' },
        ],
        showCart: false,
        showLanguageSwitcher: true,
        cta: { label: 'Order now', href: '/catalog' },
      },
    ],
  }),
  SiteFooter: def({
    type: 'SiteFooter',
    label: 'Site Footer',
    category: 'layout',
    description:
      'The ready site footer: the logo or site name with a short description (up to 200 characters), up to 4 columns of up to 8 links each, up to 8 social links (https only: instagram, tiktok, facebook, linkedin), the contacts from the site settings, a language switcher and a copyright line. layout is columns, simple (everything centered) or wide (one row: the logo at the left, the link columns in the middle, the phone and e-mail from the site settings with the social links under them at the right; below a thin line the copyright at the left and legalLinks at the right, for example the terms and the privacy policy: up to 4 links, pages of the site or https addresses, drawn only in the wide layout, and the description goes under the logo); on a tablet and a phone the columns stack. Place it only inside the site footer container (id site-footer), one per site. Empty parts are not drawn. Link addresses are pages of the site or https addresses.',
    schema: SiteFooterSchema,
    defaults: {
      layout: 'columns',
      columns: [{ title: 'Shop', links: [{ label: 'Catalog', href: '/catalog' }] }],
      social: [],
      showContacts: true,
      showLanguageSwitcher: true,
    },
    examples: [
      {
        layout: 'columns',
        about: 'Handmade ceramics from Kyiv.',
        columns: [
          { title: 'Shop', links: [{ label: 'Catalog', href: '/catalog' }, { label: 'Delivery', href: '/delivery' }] },
          { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Contact', href: '/contact' }] },
        ],
        social: [{ icon: 'instagram', href: 'https://instagram.com/example' }],
        copyright: '2026 Example Shop',
        showContacts: true,
        showLanguageSwitcher: true,
      },
      {
        layout: 'simple',
        about: 'Handmade ceramics from Kyiv.',
        columns: [{ title: 'Shop', links: [{ label: 'Catalog', href: '/catalog' }, { label: 'Delivery', href: '/delivery' }, { label: 'Contact', href: '/contact' }] }],
        social: [
          { icon: 'instagram', href: 'https://instagram.com/example' },
          { icon: 'facebook', href: 'https://facebook.com/example' },
        ],
        copyright: '2026 Example Shop',
        showContacts: true,
        showLanguageSwitcher: true,
      },
      {
        layout: 'wide',
        columns: [
          { title: 'Shop', links: [{ label: 'Catalog', href: '/catalog' }, { label: 'Delivery', href: '/delivery' }] },
          { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Contact', href: '/contact' }] },
          { title: 'Help', links: [{ label: 'Returns', href: '/returns' }, { label: 'FAQ', href: '/faq' }] },
        ],
        social: [
          { icon: 'instagram', href: 'https://instagram.com/example' },
          { icon: 'tiktok', href: 'https://tiktok.com/@example' },
          { icon: 'facebook', href: 'https://facebook.com/example' },
        ],
        copyright: '2026 Example Shop\nAll rights reserved',
        legalLinks: [
          { label: 'Public offer', href: '/offer' },
          { label: 'Privacy policy', href: '/privacy' },
        ],
        showContacts: true,
        showLanguageSwitcher: true,
      },
    ],
  }),
};
