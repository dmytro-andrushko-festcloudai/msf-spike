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
  .regex(/^[1-9]\d{0,2}\/[1-9]\d{0,2}$/, { message: 'Співвідношення сторін: "16/9"' });

export const StackSchema = primitive('Stack', {
  as: z.enum(['div', 'section', 'header', 'footer', 'nav', 'form']).default('div'),
  direction: z.enum(['row', 'column']).default('column'),
  gap: SizeValue.optional(),
  wrap: z.boolean().optional(),
  children: z.array(z.unknown()),
});

const TextSchema = primitive('Text', {
  text: z.string().min(1).max(5000),
  variant: z.enum(['h1', 'h2', 'h3', 'body', 'small']).default('body'),
  color: ColorValue.optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
});

const ButtonSchema = primitive('Button', {
  label: z.string().min(1).max(120),
  href: Href.optional(),
  variant: z.enum(['primary', 'secondary', 'outline']).default('primary'),
  size: z.enum(['sm', 'md', 'lg']).default('md'),
  type: z.enum(['link', 'submit']).default('link'),
});

const InputSchema = primitive('Input', {
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, { message: 'name: літера, далі літери, цифри, "_" або "-", до 64 символів' }),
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
});

function def<P>(d: Omit<BlockDefinition<P>, 'type'> & { type: PrimitiveType }): BlockDefinition {
  return d as unknown as BlockDefinition;
}

export const primitiveDefinitions: Record<PrimitiveType, BlockDefinition> = {
  Stack: def({
    type: 'Stack',
    label: 'Контейнер',
    category: 'layout',
    description:
      'Flex-контейнер для інших блоків: напрямок (рядок або колонка), проміжок, переніс, відступи, розміри та вирівнювання. Тег: div, section, header, footer, nav або form.',
    schema: StackSchema,
    defaults: { as: 'div', direction: 'column', children: [] },
    examples: [{ as: 'section', direction: 'row', gap: '16px', padding: '24px', adaptive: { mobile: { direction: 'column' } }, children: [] }],
  }),
  Text: def({
    type: 'Text',
    label: 'Текст',
    category: 'content',
    description: 'Заголовок (h1–h3), абзац або дрібний текст. Звичайний текст без HTML; необов’язкові колір і вирівнювання.',
    schema: TextSchema,
    defaults: { text: 'Додайте свій текст.', variant: 'body' },
    examples: [{ text: 'Ласкаво просимо', variant: 'h2', align: 'center', color: 'var(--color-text)' }],
  }),
  Button: def({
    type: 'Button',
    label: 'Кнопка',
    category: 'content',
    description: 'Кнопка-посилання (type "link" з href) або кнопка надсилання форми (type "submit"). Варіанти primary, secondary, outline; розміри sm, md, lg.',
    schema: ButtonSchema,
    defaults: { label: 'Натисніть', href: '/', variant: 'primary', size: 'md', type: 'link' },
    examples: [{ label: 'До каталогу', href: '/catalog', variant: 'primary', size: 'lg', type: 'link' }],
  }),
  Input: def({
    type: 'Input',
    label: 'Поле вводу',
    category: 'forms',
    description: 'Поле форми з підписом: text, email, tel або багаторядкове textarea. Поле name — ім’я в латиниці.',
    schema: InputSchema,
    defaults: { name: 'field', type: 'text', required: false },
    examples: [{ name: 'email', label: 'Ваш email', type: 'email', placeholder: 'name@example.com', required: true }],
  }),
  Image: def({
    type: 'Image',
    label: 'Зображення',
    category: 'content',
    description: 'Зображення за посиланням (відносним або https) з обов’язковим альтернативним текстом; вписування cover чи contain і співвідношення сторін.',
    schema: ImageSchema,
    defaults: { src: '/placeholder.png', alt: 'Зображення', fit: 'cover' },
    examples: [{ src: 'https://example.com/photo.jpg', alt: 'Фото товару', fit: 'cover', aspectRatio: '16/9' }],
  }),
};
