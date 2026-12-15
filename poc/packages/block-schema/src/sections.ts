import type { BlockDefinition } from './blocks';
import { StackSchema } from './primitives';
import { z } from 'zod';

export const SECTION_TYPES = ['HeroSection', 'FeaturesSection', 'SplitSection', 'CtaSection', 'TextSection', 'ContactSection'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

// One schema for all six names: the JSON type says which section the subtree started from, the props are a Stack's.
export const SectionSchema = StackSchema.extend({ as: z.literal('section').default('section') });

const EXAMPLE = { as: 'section', direction: 'column', gap: '24px', padding: '48px 24px', children: [] };

function section(type: SectionType, label: string, description: string): BlockDefinition {
  return {
    type,
    label,
    category: 'sections',
    description: `${description} A tree of primitive blocks: the node has the same properties as a Stack with as="section", and nested blocks are edited separately.`,
    schema: SectionSchema,
    defaults: { as: 'section', direction: 'column', children: [] },
    examples: [EXAMPLE],
  } as unknown as BlockDefinition;
}

export const sectionDefinitions: Record<SectionType, BlockDefinition> = {
  HeroSection: section('HeroSection', 'Hero section', 'Large introductory section: background image, heading, text and button.'),
  FeaturesSection: section('FeaturesSection', 'Features section', 'Heading and three cards with an image, subheading and text.'),
  SplitSection: section('SplitSection', 'Image and text section', 'Image next to a heading, text and button; stacked in a column on mobile.'),
  CtaSection: section('CtaSection', 'Call to action section', 'Coloured block with a heading and a button.'),
  TextSection: section('TextSection', 'Text section', 'Heading and a paragraph of text with a limited width.'),
  ContactSection: section('ContactSection', 'Contact form section', 'Heading, a line of text and a ready contact form: name, email, message, consent and a Send button.'),
};
