import { z } from 'zod';
import { actionProps, linkProps } from './actions';
import type { BlockDefinition } from './blocks';
import { AnchorHref, Href } from './href';
import { EmbedUrl } from './embed';
import { IconValue } from './icons';
import { ColorValue, SizeValue } from './layout';
import { adaptive, blockSchema } from './props';

export const BASE_TYPES = ['Divider', 'Badge', 'Link', 'Icon', 'Breadcrumbs', 'Iframe', 'LanguageSwitcher'] as const;
export type BaseType = (typeof BASE_TYPES)[number];

export const ARIA_LABEL = z.string().max(120).optional();
export const BASE = { size: true, spacing: true, look: true, advanced: true, identity: true } as const;

export const BADGE_SOURCES = ['product.discount', 'product.stockStatus'] as const;

export const BREADCRUMB_MAX_STEPS = 8;
const STEPS_MESSAGE = `Add from 1 to ${BREADCRUMB_MAX_STEPS} steps`;

const BreadcrumbStep = z.strictObject({
  label: z.string().min(1).max(80),
  href: Href.or(AnchorHref).optional(),
});

export const BreadcrumbsSchema = blockSchema({
  items: z.array(BreadcrumbStep).min(1, { message: STEPS_MESSAGE }).max(BREADCRUMB_MAX_STEPS, { message: STEPS_MESSAGE }),
  separator: z.enum(['chevron', 'slash']).default('chevron'),
  collapseAfter: z.number().int().min(2).max(BREADCRUMB_MAX_STEPS).optional(),
  source: z.literal('product.trail').optional(),
}, BASE);

export const LanguageSwitcherSchema = blockSchema({}, BASE);

export const IframeSchema = blockSchema({
  url: EmbedUrl,
  title: z.string().min(1).max(120),
}, BASE);

export const DividerSchema = blockSchema({
  orientation: z.enum(['horizontal', 'vertical']).default('horizontal'),
  thickness: SizeValue.optional(),
  lineColor: ColorValue.optional(),
}, BASE);

export const BadgeSchema = blockSchema({
  text: z.string().min(1).max(40),
  size: z.enum(['sm', 'md']).default('md'),
  dot: z.boolean().optional(),
  source: z.enum(BADGE_SOURCES).optional(),
  color: ColorValue.optional(),
}, BASE);

export const LinkSchema = blockSchema({
  text: z.string().min(1).max(200),
  color: ColorValue.optional(),
  ...linkProps,
  ...actionProps,
}, BASE);

export const IconSchema = blockSchema({
  icon: IconValue,
  iconSize: adaptive(SizeValue.optional()),
  iconColor: ColorValue.optional(),
  ariaLabel: ARIA_LABEL,
  ...linkProps,
  ...actionProps,
}, BASE);

type Def = Omit<BlockDefinition, 'type'> & { type: BaseType };
const def = (d: Def) => d as unknown as BlockDefinition;

export const baseDefinitions: Record<BaseType, BlockDefinition> = {
  Divider: def({
    type: 'Divider',
    label: 'Divider',
    category: 'content',
    description: 'A thin line that separates blocks, horizontal or vertical. Thickness and colour are optional.',
    schema: DividerSchema,
    defaults: { orientation: 'horizontal', thickness: '1px' },
    examples: [{ orientation: 'horizontal', thickness: '2px', lineColor: 'var(--color-muted)', margin: '16px 0' }],
  }),
  Badge: def({
    type: 'Badge',
    label: 'Badge',
    category: 'content',
    description:
      'A small label such as "New" or "Sale", optionally with a dot. With source "product.discount" it shows the discount of the product (nothing without a sale); with "product.stockStatus" its stock status. The text field is ignored then.',
    schema: BadgeSchema,
    defaults: { text: 'New', size: 'md' },
    examples: [{ text: 'Sale', size: 'sm', dot: true, bgColor: 'var(--color-accent-default)', color: 'var(--color-on-accent)' }],
  }),
  Link: def({
    type: 'Link',
    label: 'Link',
    category: 'content',
    description:
      'A link that looks like text. On click it opens a page, https address or #block-id, or controls another block with invoke. Without a link it is plain text.',
    schema: LinkSchema,
    defaults: { text: 'Learn more', href: '/' },
    examples: [{ text: 'Read the story', href: '/about' }],
  }),
  Icon: def({
    type: 'Icon',
    label: 'Icon',
    category: 'content',
    description:
      'One icon from a fixed list (cart, user, heart, menu, mail, phone, instagram, tiktok, facebook, linkedin) with a size and a colour. Clickable like a link; a clickable icon needs ariaLabel.',
    schema: IconSchema,
    defaults: { icon: 'heart', iconSize: '24px' },
    examples: [{ icon: 'cart', iconSize: '28px', ariaLabel: 'Cart', href: '/cart' }],
  }),
  Breadcrumbs: def({
    type: 'Breadcrumbs',
    label: 'Breadcrumbs',
    category: 'content',
    description:
      'A trail of steps such as Home > Shop > Product, each with a label and an optional link; the last step is the current page. Separator chevron or slash; collapseAfter folds the middle steps into "…" when there are more. With source "product.trail" on the product page the trail is Home, the collection and the product name, and items are ignored.',
    schema: BreadcrumbsSchema,
    defaults: { items: [{ label: 'Home', href: '/' }, { label: 'Catalog', href: '/catalog' }, { label: 'Page' }], separator: 'chevron' },
    examples: [{ items: [{ label: 'Home', href: '/' }, { label: 'Shop', href: '/shop' }, { label: 'Mug' }], separator: 'slash', collapseAfter: 4 }],
  }),
  Iframe: def({
    type: 'Iframe',
    label: 'Embed',
    category: 'content',
    description:
      'Embeds a Google Maps map, a YouTube video or a Vimeo video by its embed link; no other site is accepted. The title tells screen readers what the frame shows. The height is set like any block height.',
    schema: IframeSchema,
    defaults: { url: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d10161.5!2d30.5234!3d50.4501!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2zNTDCsDI3JzAwLjQiTiAzMMKwMzEnMjQuMiJF!5e0!3m2!1sen!2sua!4v1', title: 'Map', widthMode: 'fill', heightMode: 'fixed', height: '360px' },
    examples: [{ url: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d10161.5!2d30.5234!3d50.4501!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2zNTDCsDI3JzAwLjQiTiAzMMKwMzEnMjQuMiJF!5e0!3m2!1sen!2sua!4v1', title: 'Our location', widthMode: 'fill', heightMode: 'fixed', height: '360px' }],
  }),
  LanguageSwitcher: def({
    type: 'LanguageSwitcher',
    label: 'Language Switcher',
    category: 'layout',
    description:
      'Links to the other languages of the site, by name, for the header. Each link opens the same page in that language when it is published there, and the home page of that language otherwise; only languages that are published are listed, and the current one is marked. It has no settings of its own and works without scripts.',
    schema: LanguageSwitcherSchema,
    defaults: {},
    examples: [{}],
  }),
};
