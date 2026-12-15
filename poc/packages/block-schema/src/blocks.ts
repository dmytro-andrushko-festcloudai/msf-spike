import { z } from 'zod';
import { Href } from './href';
import { PRIMITIVE_TYPES, primitiveDefinitions, type PrimitiveType } from './primitives';
import { SECTION_TYPES, sectionDefinitions, type SectionType } from './sections';

export type FlatBlockType = 'Header' | 'Footer' | 'Banner' | 'RichText' | 'ContactForm' | ProductBlockType;
/** The blocks of a product page that no base block replaces: they take the product from the page. */
export const PRODUCT_ELEMENT_TYPES = ['ProductGallery', 'ProductMeta'] as const;
export type ProductBlockType = (typeof PRODUCT_ELEMENT_TYPES)[number];

export type BlockType = FlatBlockType | PrimitiveType | SectionType;

// The flat blocks that have React components and Puck fields; the primitives and sections are added in ALL_BLOCK_TYPES.
export const BLOCK_TYPES: readonly FlatBlockType[] = [
  'Header',
  'Footer',
  'Banner',
  'RichText',
  'ContactForm',
  ...PRODUCT_ELEMENT_TYPES,
];

export const ALL_BLOCK_TYPES: readonly BlockType[] = [...BLOCK_TYPES, ...PRIMITIVE_TYPES, ...SECTION_TYPES];

export interface BlockDefinition<P = unknown> {
  type: BlockType;
  label: string;
  category: 'layout' | 'content' | 'commerce' | 'forms' | 'sections';
  description: string;
  /** Placed by the app: the owner arranges what is around and inside it, but cannot remove it. */
  system?: true;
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

const ProductGallerySchema = z.strictObject({
  thumbnails: z.enum(['bottom', 'left']),
  aspectRatio: z.enum(['1/1', '4/3', '3/4', '16/9']),
});
const ProductMetaSchema = z.strictObject({ label: z.string().min(1).max(40) });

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
  ContactForm: def({
    type: 'ContactForm',
    label: 'Contact form',
    category: 'forms',
    description: 'Form for customer enquiries with a title and a button label.',
    schema: ContactFormSchema,
    defaults: { title: 'Contact us', submitLabel: 'Send' },
    examples: [{ title: 'Write to us', submitLabel: 'Send' }],
  }),
  ProductGallery: def({
    type: 'ProductGallery',
    label: 'Product Gallery',
    category: 'commerce',
    description: 'Photos of the product with thumbnails.',
    schema: ProductGallerySchema,
    defaults: { thumbnails: 'bottom', aspectRatio: '1/1' },
    examples: [{ thumbnails: 'bottom', aspectRatio: '1/1' }],
  }),
  ProductMeta: def({
    type: 'ProductMeta',
    label: 'Product Meta / SKU',
    category: 'commerce',
    description: 'Stock keeping unit of the product.',
    schema: ProductMetaSchema,
    defaults: { label: 'SKU' },
    examples: [{ label: 'SKU' }],
  }),
};
