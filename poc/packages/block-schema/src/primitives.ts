import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { Href } from './href';
import { ColorValue, SizeValue, adaptiveOf, layoutFields, visualFields } from './layout';

export const PRIMITIVE_TYPES = ['Stack', 'Text', 'Button', 'Input', 'Image'] as const;
export type PrimitiveType = (typeof PRIMITIVE_TYPES)[number];

export const ADAPTIVE_OWN_KEYS = {
  Stack: ['direction', 'gap', 'wrap'],
  Text: ['variant', 'align'],
  Button: ['variant', 'size'],
  Input: [],
  Image: [],
} as const satisfies Record<PrimitiveType, readonly string[]>;

function primitive<S extends Record<string, z.ZodType>>(type: PrimitiveType, own: S) {
  const shape = { ...own, ...layoutFields, ...visualFields };
  return z.strictObject({ ...shape, adaptive: adaptiveOf(shape, ADAPTIVE_OWN_KEYS[type]).optional() });
}

export const AspectRatio = z
  .string()
  .regex(/^[1-9]\d{0,2}\/[1-9]\d{0,2}$/, { message: 'Aspect ratio: "16/9"' });

export const StackSchema = primitive('Stack', {
  as: z.enum(['div', 'section', 'header', 'footer', 'nav', 'form']).default('div'),
  direction: z.enum(['row', 'column']).default('column'),
  gap: SizeValue.optional(),
  wrap: z.boolean().optional(),
  children: z.array(z.unknown()),
});

export const PRODUCT_TEXT_SOURCES = [
  'product.name',
  'product.price',
  'product.compareAtPrice',
  'product.description',
  'product.sku',
  'product.stockStatus',
] as const;

const TextSchema = primitive('Text', {
  text: z.string().min(1).max(5000),
  variant: z.enum(['h1', 'h2', 'h3', 'body', 'small']).default('body'),
  color: ColorValue.optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  source: z.enum(PRODUCT_TEXT_SOURCES).optional(),
});

const ButtonSchema = primitive('Button', {
  label: z.string().min(1).max(120),
  href: Href.optional(),
  variant: z.enum(['primary', 'secondary', 'outline']).default('primary'),
  size: z.enum(['sm', 'md', 'lg']).default('md'),
  type: z.enum(['link', 'submit', 'addToCart']).default('link'),
});

const InputSchema = primitive('Input', {
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, { message: 'name: a letter, then letters, digits, "_" or "-", up to 64 characters' }),
  label: z.string().max(120).optional(),
  type: z.enum(['text', 'email', 'tel', 'textarea']).default('text'),
  placeholder: z.string().max(120).optional(),
  required: z.boolean().default(false),
});

const ImageSchema = primitive('Image', {
  src: Href,
  alt: z.string().max(200),
  fit: z.enum(['cover', 'contain']).default('cover'),
  aspectRatio: AspectRatio.optional(),
  source: z.literal('product.image').optional(),
});

function def<P>(d: Omit<BlockDefinition<P>, 'type'> & { type: PrimitiveType }): BlockDefinition {
  return d as unknown as BlockDefinition;
}

export const primitiveDefinitions: Record<PrimitiveType, BlockDefinition> = {
  Stack: def({
    type: 'Stack',
    label: 'Container',
    category: 'layout',
    description:
      'Flex container for other blocks: direction (row or column), gap, wrap, spacing, sizes and alignment. Tag: div, section, header, footer, nav or form.',
    schema: StackSchema,
    defaults: { as: 'div', direction: 'column', children: [] },
    examples: [{ as: 'section', direction: 'row', gap: '16px', padding: '24px', adaptive: { mobile: { direction: 'column' } }, children: [] }],
  }),
  Text: def({
    type: 'Text',
    label: 'Text',
    category: 'content',
    description:
      'Heading (h1–h3), paragraph or small text. Plain text without HTML; optional colour and alignment. With a source (product.name, product.price...) the text comes from the product and the text field is ignored.',
    schema: TextSchema,
    defaults: { text: 'Add your text.', variant: 'body' },
    examples: [{ text: 'Welcome', variant: 'h2', align: 'center', color: 'var(--color-text)' }],
  }),
  Button: def({
    type: 'Button',
    label: 'Button',
    category: 'content',
    description: 'Link button (type "link" with href), form submit button (type "submit") or add-to-cart button for the product (type "addToCart"). Variants primary, secondary, outline; sizes sm, md, lg.',
    schema: ButtonSchema,
    defaults: { label: 'Click here', href: '/', variant: 'primary', size: 'md', type: 'link' },
    examples: [{ label: 'To the catalog', href: '/catalog', variant: 'primary', size: 'lg', type: 'link' }],
  }),
  Input: def({
    type: 'Input',
    label: 'Input field',
    category: 'forms',
    description: 'Form field with a label: text, email, tel or multi-line textarea. The name field is the field name in Latin letters.',
    schema: InputSchema,
    defaults: { name: 'field', type: 'text', required: false },
    examples: [{ name: 'email', label: 'Your email', type: 'email', placeholder: 'name@example.com', required: true }],
  }),
  Image: def({
    type: 'Image',
    label: 'Image',
    category: 'content',
    description:
      'Image from a link (relative or https) with required alternative text; cover or contain fit and aspect ratio. With source "product.image" it shows the product photo.',
    schema: ImageSchema,
    defaults: { src: '/placeholder.png', alt: 'Image', fit: 'cover' },
    examples: [{ src: 'https://example.com/photo.jpg', alt: 'Product photo', fit: 'cover', aspectRatio: '16/9' }],
  }),
};
