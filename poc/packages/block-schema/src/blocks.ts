import { z } from 'zod';
import { Href } from './href';
import { PRIMITIVE_TYPES, primitiveDefinitions, type PrimitiveType } from './primitives';
import { SECTION_TYPES, sectionDefinitions, type SectionType } from './sections';

export type FlatBlockType = 'Header' | 'Footer' | 'Banner' | 'RichText' | 'ProductGrid' | 'Faq' | 'ContactForm';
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
    label: 'Шапка',
    category: 'layout',
    description: 'Верхня частина сторінки з назвою магазину та навігаційними посиланнями.',
    schema: HeaderSchema,
    defaults: { logoText: 'Мій магазин', links: [] },
    examples: [
      {
        logoText: 'Мій магазин',
        links: [
          { label: 'Каталог', href: '/catalog' },
          { label: 'Контакти', href: '/contacts' },
        ],
      },
    ],
  }),
  Footer: def({
    type: 'Footer',
    label: 'Підвал',
    category: 'layout',
    description: 'Нижня частина сторінки з авторськими правами та посиланнями.',
    schema: FooterSchema,
    defaults: { copyright: '© Мій магазин', links: [] },
    examples: [
      {
        copyright: '© 2026 Мій магазин',
        links: [{ label: 'Доставка і оплата', href: '/delivery' }],
      },
    ],
  }),
  Banner: def({
    type: 'Banner',
    label: 'Банер',
    category: 'content',
    description: 'Великий банер із заголовком, підзаголовком, зображенням і кнопкою дії.',
    schema: BannerSchema,
    defaults: { title: 'Ласкаво просимо' },
    examples: [
      {
        title: 'Весняний розпродаж',
        subtitle: 'Знижки до 30% на всю колекцію',
        imageUrl: 'https://example.com/banner.jpg',
        ctaLabel: 'До каталогу',
        ctaHref: '/catalog',
      },
    ],
  }),
  RichText: def({
    type: 'RichText',
    label: 'Текст',
    category: 'content',
    description:
      'Текстовий блок із необов’язковим заголовком. Тіло — звичайний текст без HTML, абзаци розділяються порожнім рядком.',
    schema: RichTextSchema,
    defaults: { body: 'Додайте свій текст.' },
    examples: [
      {
        heading: 'Про нас',
        body: 'Ми продаємо якісні товари.\n\nДоставляємо по всій Україні.',
      },
    ],
  }),
  ProductGrid: def({
    type: 'ProductGrid',
    label: 'Сітка товарів',
    category: 'commerce',
    description: 'Сітка товарів з обраної колекції: кількість товарів і кількість колонок.',
    schema: ProductGridSchema,
    defaults: { collectionId: '', limit: 8, columns: 4 },
    examples: [{ collectionId: 'featured', limit: 8, columns: 4 }],
  }),
  Faq: def({
    type: 'Faq',
    label: 'Поширені запитання',
    category: 'content',
    description: 'Список запитань і відповідей.',
    schema: FaqSchema,
    defaults: { items: [{ question: 'Запитання?', answer: 'Відповідь.' }] },
    examples: [
      {
        items: [
          { question: 'Як замовити?', answer: 'Додайте товар у кошик і оформіть замовлення.' },
          { question: 'Скільки триває доставка?', answer: 'Від 1 до 3 днів.' },
        ],
      },
    ],
  }),
  ContactForm: def({
    type: 'ContactForm',
    label: 'Форма зв’язку',
    category: 'forms',
    description: 'Форма для звернень клієнтів із заголовком і написом на кнопці.',
    schema: ContactFormSchema,
    defaults: { title: 'Зв’яжіться з нами', submitLabel: 'Надіслати' },
    examples: [{ title: 'Напишіть нам', submitLabel: 'Надіслати' }],
  }),
};
