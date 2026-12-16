import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { actionProps, linkProps } from './actions';
import { ARIA_LABEL, BASE, BASE_TYPES, baseDefinitions, type BaseType } from './base-blocks';
import { FORM_TYPES, FieldName, formDefinitions, type FormType } from './form-blocks';
import { LAYOUT_TYPES, layoutDefinitions, type LayoutType } from './layout-blocks';
import { SHOP_TYPES, shopDefinitions, type ShopType } from './shop-blocks';
import { HEADER_SCROLL_VALUES, SITE_PART_TYPES, sitePartDefinitions, type SitePartType } from './site-parts';
import { SizeValue } from './layout';
import { MediaId, MediaUrl } from './media-url';
import { adaptive, blockSchema } from './props';

export const PRIMITIVE_TYPES = ['Stack', 'Grid', 'Text', 'Button', 'Input', 'Image', ...BASE_TYPES, ...FORM_TYPES, ...LAYOUT_TYPES, ...SHOP_TYPES, ...SITE_PART_TYPES] as const;
export type PrimitiveType = (typeof PRIMITIVE_TYPES)[number];

export const AspectRatio = z
  .string()
  .regex(/^[1-9]\d{0,2}\/[1-9]\d{0,2}$/, { message: 'Aspect ratio: "16/9"' });

export const StackSchema = blockSchema({
  as: z.enum(['div', 'section', 'header', 'footer', 'nav']).default('div'),
  direction: adaptive(z.enum(['row', 'column']).default('column')),
  gap: adaptive(SizeValue.optional()),
  wrap: adaptive(z.boolean().optional()),
  headerScroll: z
    .enum(HEADER_SCROLL_VALUES)
    .optional()
    .describe('Only on the site header container (id site-header): static scrolls away with the page, sticky stays at the top, autoHide hides when scrolling down and shows when scrolling up. Absent means static; a new site writes sticky'),
  ariaLabel: ARIA_LABEL,
  ...linkProps,
  ...actionProps,
  children: z.array(z.unknown()),
}, { ...BASE, align: true, background: true });

export const GRID_MAX_COLUMNS = 12;

export const GridSchema = blockSchema({
  columns: adaptive(
    z.number().int({ message: 'Columns: a whole number from 1 to 12' }).min(1, { message: 'Columns: a whole number from 1 to 12' }).max(GRID_MAX_COLUMNS, { message: 'Columns: a whole number from 1 to 12' }).default(3),
  ),
  gap: adaptive(SizeValue.optional()),
  children: z.array(z.unknown()),
}, { ...BASE, background: true });

export const PRODUCT_TEXT_SOURCES = [
  'product.name',
  'product.price',
  'product.compareAtPrice',
  'product.description',
  'product.sku',
  'product.stockStatus',
] as const;

export const ITEM_TEXT_SOURCES = ['item.title', 'item.text'] as const;

/** The contacts in the site's published settings; plain text, never a link. */
export const SITE_TEXT_SOURCES = ['site.email', 'site.phone'] as const;

const TextSchema = blockSchema({
  text: z.string().min(1).max(5000),
  variant: adaptive(z.enum(['h1', 'h2', 'h3', 'body', 'small']).default('body')),
  source: z.enum([...PRODUCT_TEXT_SOURCES, ...ITEM_TEXT_SOURCES, ...SITE_TEXT_SOURCES]).optional(),
}, { ...BASE, textStyle: true });

const ButtonSchema = blockSchema({
  label: z.string().min(1).max(120),
  ariaLabel: ARIA_LABEL,
  ...linkProps,
  ...actionProps,
  variant: adaptive(z.enum(['primary', 'secondary', 'outline']).default('primary')),
  size: adaptive(z.enum(['sm', 'md', 'lg']).default('md')),
}, BASE);

const NumberBound = z.number().min(-1e9).max(1e9);

const InputSchema = blockSchema({
  name: FieldName,
  label: z.string().max(120).optional(),
  type: z.enum(['text', 'email', 'tel', 'number']).default('text'),
  multiline: z.boolean().optional(),
  rows: z.number().int().min(2).max(12).optional(),
  min: NumberBound.optional(),
  max: NumberBound.optional(),
  step: NumberBound.positive().optional(),
  stepper: z.boolean().optional(),
  placeholder: z.string().max(120).optional(),
  required: z.boolean().default(false),
}, BASE);

const ImageSchema = blockSchema({
  src: MediaUrl.optional(),
  mediaId: MediaId.optional(),
  alt: z.string().max(200),
  fit: z.enum(['cover', 'contain']).default('cover'),
  aspectRatio: AspectRatio.optional(),
  source: z.enum(['product.image', 'item.image']).optional(),
  ariaLabel: ARIA_LABEL,
  ...linkProps,
  ...actionProps,
}, BASE);

function def<P>(d: Omit<BlockDefinition<P>, 'type'> & { type: Exclude<PrimitiveType, BaseType | FormType | LayoutType | ShopType | SitePartType> }): BlockDefinition {
  return d as unknown as BlockDefinition;
}

export const primitiveDefinitions: Record<PrimitiveType, BlockDefinition> = {
  Stack: def({
    type: 'Stack',
    label: 'Container',
    category: 'layout',
    description:
      'Flex container for other blocks: direction (row or column), gap, wrap, spacing, sizes and alignment. Tag: div, section, header, footer or nav. headerScroll (static, sticky or autoHide) is set only on the site header container (id site-header) and says how the header behaves when the page scrolls.',
    schema: StackSchema,
    defaults: { as: 'div', direction: 'column', children: [] },
    examples: [{ as: 'section', direction: 'row', gap: '16px', padding: '24px', adaptive: { mobile: { direction: 'column' } }, children: [] }],
  }),
  Grid: def({
    type: 'Grid',
    label: 'Grid',
    category: 'layout',
    description:
      'Grid container for other blocks: 1 to 12 equal columns, a gap, and its own number of columns for tablet and mobile. Blocks fill the cells one after another.',
    schema: GridSchema,
    defaults: { columns: 3, gap: '16px', adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } }, children: [] },
    examples: [{ columns: 4, gap: '24px', adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } }, children: [] }],
  }),
  Text: def({
    type: 'Text',
    label: 'Text',
    category: 'content',
    description:
      'Heading (h1–h3), paragraph or small text. Plain text without HTML; optional colour and alignment. With a source (product.name, product.price...) the text comes from the product and the text field is ignored; inside a List the sources item.title and item.text show the item being drawn; site.email and site.phone show the contacts from the site settings as plain text (nothing when they are not set).',
    schema: TextSchema,
    defaults: { text: 'Add your text.', variant: 'body' },
    examples: [{ text: 'Welcome', variant: 'h2', align: 'center', color: 'var(--color-text)' }],
  }),
  Button: def({
    type: 'Button',
    label: 'Button',
    category: 'content',
    description: 'Button with a label. On click it opens a link (href: a page, https or #block-id), or runs one action: addToCart or toggleWishlist for the product, invoke (show, hide or toggle another block by its id), submit (inside a form). Variants primary, secondary, outline; sizes sm, md, lg.',
    schema: ButtonSchema,
    defaults: { label: 'Click here', href: '/', variant: 'primary', size: 'md' },
    examples: [{ label: 'To the catalog', href: '/catalog', variant: 'primary', size: 'lg' }],
  }),
  Input: def({
    type: 'Input',
    label: 'Input field',
    category: 'forms',
    description: 'Form field with a label: text, email, tel or number; multiline makes it a text area with rows lines. A number field can set min, max and step, and stepper adds minus and plus buttons. The name field is the field name in Latin letters.',
    schema: InputSchema,
    defaults: { name: 'field', type: 'text', required: false },
    examples: [{ name: 'email', label: 'Your email', type: 'email', placeholder: 'name@example.com', required: true }],
  }),
  Image: def({
    type: 'Image',
    label: 'Image',
    category: 'content',
    description:
      'Image from the media library with required alternative text; cover or contain fit and aspect ratio. Pick the file in the library: only library images are accepted. With source "product.image" it shows the product photo; inside a List the source "item.image" shows the picture of the item.',
    schema: ImageSchema,
    defaults: { src: '/block-assets/placeholder-16x9.svg', alt: 'Image', fit: 'cover' },
    examples: [{ src: '/block-assets/placeholder-16x9.svg', alt: 'Product photo', fit: 'cover', aspectRatio: '16/9' }],
  }),
  ...baseDefinitions,
  ...formDefinitions,
  ...layoutDefinitions,
  ...shopDefinitions,
  ...sitePartDefinitions,
};
