import type { BlockDefinition } from './blocks';
import { StackSchema } from './primitives';
import { z } from 'zod';

export const SECTION_TYPES = ['HeroSection', 'FeaturesSection', 'SplitSection', 'CtaSection', 'TextSection', 'FormSection'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

// One schema for all six names: the JSON type says which section the subtree started from, the props are a Stack's.
export const SectionSchema = StackSchema.extend({ as: z.literal('section').default('section') });

const EXAMPLE = { as: 'section', direction: 'column', gap: '24px', padding: '48px 24px', children: [] };

function section(type: SectionType, label: string, description: string): BlockDefinition {
  return {
    type,
    label,
    category: 'sections',
    description: `${description} Дерево з базових блоків: вузол має ті самі властивості, що й Stack з as="section", а вкладені блоки редагуються окремо.`,
    schema: SectionSchema,
    defaults: { as: 'section', direction: 'column', children: [] },
    examples: [EXAMPLE],
  } as unknown as BlockDefinition;
}

export const sectionDefinitions: Record<SectionType, BlockDefinition> = {
  HeroSection: section('HeroSection', 'Секція «Герой»', 'Велика вступна секція: фонове зображення, заголовок, текст і кнопка.'),
  FeaturesSection: section('FeaturesSection', 'Секція «Переваги»', 'Заголовок і три картки з зображенням, підзаголовком і текстом.'),
  SplitSection: section('SplitSection', 'Секція «Зображення і текст»', 'Зображення поруч із заголовком, текстом і кнопкою; на мобільному колонкою.'),
  CtaSection: section('CtaSection', 'Секція «Заклик до дії»', 'Кольоровий блок із заголовком і кнопкою.'),
  TextSection: section('TextSection', 'Секція «Текст»', 'Заголовок і абзац тексту обмеженої ширини.'),
  FormSection: section('FormSection', 'Секція «Форма»', 'Форма із заголовком, трьома полями вводу та кнопкою надсилання.'),
};
