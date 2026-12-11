import { z } from 'zod';
import { Href } from './href';
import { ColorValue } from './layout';
import { PRIMITIVE_TYPES, primitiveDefinitions, type PrimitiveType } from './primitives';
import { SECTION_TYPES, sectionDefinitions, type SectionType } from './sections';

export type FlatBlockType = 'Header' | 'Footer' | 'Banner' | 'RichText' | 'ProductGrid' | 'Faq' | 'ContactForm' | 'ShopContent' | ProductBlockType;
/** The parts of the product page that sit inside a ProductSection. */
export const PRODUCT_ELEMENT_TYPES = [
  'ProductTitle',
  'ProductPrice',
  'BuyButton',
  'ProductGallery',
  'ProductDescription',
  'StockStatus',
  'ProductMeta',
] as const;
export type ProductBlockType = 'ProductSection' | (typeof PRODUCT_ELEMENT_TYPES)[number];

/** A product page without any of these cannot sell its product. */
export const REQUIRED_PRODUCT_BLOCKS = ['ProductSection', 'ProductTitle', 'ProductPrice', 'BuyButton'] as const;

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
  'ProductSection',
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

const ProductGridSchema = z.strictObject({
  collectionId: z.string(),
  limit: z.number().int().min(1).max(24),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});

const FaqSchema = z.strictObject({
  items: z.array(z.strictObject({ question: z.string(), answer: z.string() })).min(1).max(20),
});

const ShopContentSchema = z.strictObject({
  view: z.enum(['catalog', 'cart', 'checkout', 'order']),
});

const Align = z.enum(['left', 'center']);

const ProductSectionSchema = z.strictObject({
  layout: z.enum(['2-columns', '1-column']),
  media: z.array(z.unknown()),
  children: z.array(z.unknown()),
});

const ProductTitleSchema = z.strictObject({ tag: z.enum(['h1', 'h2']), align: Align, color: ColorValue.optional() });
const ProductPriceSchema = z.strictObject({ showCompareAt: z.boolean(), color: ColorValue.optional() });
const BuyButtonSchema = z.strictObject({
  label: z.string().min(1).max(50),
  variant: z.enum(['primary', 'secondary', 'outline']),
  showQuantity: z.boolean(),
});
const ProductGallerySchema = z.strictObject({
  thumbnails: z.enum(['bottom', 'left']),
  aspectRatio: z.enum(['1/1', '4/3', '3/4', '16/9']),
});
const ProductDescriptionSchema = z.strictObject({ align: Align });
const StockStatusSchema = z.strictObject({ inStockText: z.string().min(1).max(50), outOfStockText: z.string().min(1).max(50) });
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
  ProductSection: def({
    type: 'ProductSection',
    label: 'Product Section',
    category: 'commerce',
    description: 'The working part of the product page: a media column and an information column.',
    system: true,
    schema: ProductSectionSchema,
    defaults: { layout: '2-columns', media: [], children: [] },
    examples: [{ layout: '2-columns', media: [], children: [] }],
  }),
  ProductTitle: def({
    type: 'ProductTitle',
    label: 'Product Title',
    category: 'commerce',
    description: 'Name of the product on its page.',
    schema: ProductTitleSchema,
    defaults: { tag: 'h1', align: 'left' },
    examples: [{ tag: 'h1', align: 'left' }],
  }),
  ProductPrice: def({
    type: 'ProductPrice',
    label: 'Product Price',
    category: 'commerce',
    description: 'Price of the product, with the old price when it is on sale.',
    schema: ProductPriceSchema,
    defaults: { showCompareAt: true },
    examples: [{ showCompareAt: true }],
  }),
  BuyButton: def({
    type: 'BuyButton',
    label: 'Buy Button',
    category: 'commerce',
    description: 'Adds the product of the page to the cart.',
    schema: BuyButtonSchema,
    defaults: { label: 'Add to cart', variant: 'primary', showQuantity: true },
    examples: [{ label: 'Add to cart', variant: 'primary', showQuantity: true }],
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
  ProductDescription: def({
    type: 'ProductDescription',
    label: 'Product Description',
    category: 'commerce',
    description: 'Description of the product.',
    schema: ProductDescriptionSchema,
    defaults: { align: 'left' },
    examples: [{ align: 'left' }],
  }),
  StockStatus: def({
    type: 'StockStatus',
    label: 'Stock Status',
    category: 'commerce',
    description: 'Whether the product is in stock.',
    schema: StockStatusSchema,
    defaults: { inStockText: 'In stock', outOfStockText: 'Out of stock' },
    examples: [{ inStockText: 'In stock', outOfStockText: 'Out of stock' }],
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
