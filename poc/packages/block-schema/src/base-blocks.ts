import { z } from 'zod';
import { actionProps, linkProps } from './actions';
import type { BlockDefinition } from './blocks';
import { IconValue } from './icons';
import { ColorValue, SizeValue } from './layout';
import { adaptive, blockSchema } from './props';

export const BASE_TYPES = ['Divider', 'Badge', 'Link', 'Icon'] as const;
export type BaseType = (typeof BASE_TYPES)[number];

export const ARIA_LABEL = z.string().max(120).optional();
export const BASE = { size: true, spacing: true, look: true, advanced: true, identity: true } as const;

export const BADGE_SOURCES = ['product.discount', 'product.stockStatus'] as const;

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
};
