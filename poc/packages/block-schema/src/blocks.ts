import { z } from 'zod';
import { Href } from './href';
import { PRIMITIVE_TYPES, primitiveDefinitions, type PrimitiveType } from './primitives';
import { SECTION_TYPES, sectionDefinitions, type SectionType } from './sections';

export type FlatBlockType = 'Header' | 'Footer' | 'Banner' | 'RichText' | 'ProductGrid' | 'Faq' | 'ContactForm' | 'ShopContent';
export type BlockType = FlatBlockType | PrimitiveType | SectionType;

// The seven flat blocks that have React components and Puck fields; the primitives and sections are added in ALL_BLOCK_TYPES.
export const BLOCK_TYPES: readonly FlatBlockType[] = [
  'Header',
  'Footer',
  'Banner',
  'RichText',
  'ProductGrid',
  'Faq',
  'ContactForm',
  'ShopContent',
];

export const ALL_BLOCK_TYPES: readonly BlockType[] = [...BLOCK_TYPES, ...PRIMITIVE_TYPES, ...SECTION_TYPES];

export interface BlockDefinition<P = unknown> {
  type: BlockType;
  label: string;
  category: 'layout' | 'content' | 'commerce' | 'forms' | 'sections';
  description: string;
  schema: z.ZodType<P>;
  defaults: P;
  examples: P[];
}

const Link = z.strictObject({ label: z.string(), href: Href });

const HeaderSchema = z.strictObject({
  logoText: z.string().min(1).max(40),
  links: z.array(Link).max(8),
});

const FooterSchema = z.strictObject({
  copyright: z.string(),
  links: z.array(Link).max(12),
});

const BannerSchema = z.strictObject({
  title: z.string().min(1).max(120),
  subtitle: z.string().optional(),
  imageUrl: Href.optional(),
  ctaLabel: z.string().optional(),
  ctaHref: Href.optional(),
});

const RichTextSchema = z.strictObject({
  heading: z.string().optional(),
  body: z.string().min(1).max(5000),
});

const ProductGridSchema = z.strictObject({
  collectionId: z.string(),
  limit: z.number().int().min(1).max(24),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

const FaqSchema = z.strictObject({
  items: z.array(z.strictObject({ question: z.string(), answer: z.string() })).min(1).max(20),
});

const ShopContentSchema = z.strictObject({
  view: z.enum(['catalog', 'product', 'cart', 'checkout', 'order']),
});

const ContactFormSchema = z.strictObject({
  title: z.string(),
  submitLabel: z.string(),
});

function def<P>(d: BlockDefinition<P>): BlockDefinition {
  return d as BlockDefinition;
}

export const blockDefinitions: { [K in BlockType]: BlockDefinition } = {
  ...primitiveDefinitions,
  ...sectionDefinitions,
  Header: def({
    type: 'Header',
    label: 'Header',
    category: 'layout',
    description: 'Top of the page with the store name and navigation links.',
    schema: HeaderSchema,
    defaults: { logoText: 'My store', links: [] },
    examples: [
      {
        logoText: 'My store',
        links: [
          { label: 'Catalog', href: '/catalog' },
          { label: 'Contacts', href: '/contacts' },
        ],
      },
    ],
  }),
  Footer: def({
    type: 'Footer',
    label: 'Footer',
    category: 'layout',
    description: 'Bottom of the page with the copyright notice and links.',
    schema: FooterSchema,
    defaults: { copyright: '© My store', links: [] },
    examples: [
      {
        copyright: '© 2026 My store',
        links: [{ label: 'Delivery and payment', href: '/delivery' }],
      },
    ],
  }),
  Banner: def({
    type: 'Banner',
    label: 'Banner',
    category: 'content',
    description: 'Large banner with a title, subtitle, image and call-to-action button.',
    schema: BannerSchema,
    defaults: { title: 'Welcome' },
    examples: [
      {
        title: 'Spring sale',
        subtitle: 'Up to 30% off the whole collection',
        imageUrl: 'https://example.com/banner.jpg',
        ctaLabel: 'To the catalog',
        ctaHref: '/catalog',
      },
    ],
  }),
  RichText: def({
    type: 'RichText',
    label: 'Text',
    category: 'content',
    description:
      'Text block with an optional heading. The body is plain text without HTML; paragraphs are separated by a blank line.',
    schema: RichTextSchema,
    defaults: { body: 'Add your text.' },
    examples: [
      {
        heading: 'About us',
        body: 'We sell quality goods.\n\nWe deliver across the country.',
      },
    ],
  }),
  ProductGrid: def({
    type: 'ProductGrid',
    label: 'Product grid',
    category: 'commerce',
    description: "Grid of the site's products: number of products and number of columns.",
    schema: ProductGridSchema,
    defaults: { collectionId: '', limit: 8, columns: 4 },
    examples: [{ collectionId: 'featured', limit: 8, columns: 4 }],
  }),
  Faq: def({
    type: 'Faq',
    label: 'FAQ',
    category: 'content',
    description: 'List of questions and answers.',
    schema: FaqSchema,
    defaults: { items: [{ question: 'Question?', answer: 'Answer.' }] },
    examples: [
      {
        items: [
          { question: 'How do I order?', answer: 'Add a product to the cart and check out.' },
          { question: 'How long does delivery take?', answer: 'From 1 to 3 days.' },
        ],
      },
    ],
  }),
  ContactForm: def({
    type: 'ContactForm',
    label: 'Contact form',
    category: 'forms',
    description: 'Form for customer enquiries with a title and a button label.',
    schema: ContactFormSchema,
    defaults: { title: 'Contact us', submitLabel: 'Send' },
    examples: [{ title: 'Write to us', submitLabel: 'Send' }],
  }),
  ShopContent: def({
    type: 'ShopContent',
    label: 'Shop content',
    category: 'commerce',
    description: 'The working part of a system shop page. It belongs to that page only; do not add it elsewhere.',
    schema: ShopContentSchema,
    defaults: { view: 'catalog' },
    examples: [{ view: 'cart' }],
  }),
};
