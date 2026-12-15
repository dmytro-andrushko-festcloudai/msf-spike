import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { BASE } from './base-blocks';
import { blockSchema } from './props';

/** The containers that come after Stack and Grid. Those two are primitives in `primitives.ts`. */
export const LAYOUT_TYPES = ['Accordion'] as const;
export type LayoutType = (typeof LAYOUT_TYPES)[number];

export const ACCORDION_MAX_ITEMS = 30;

const AccordionItem = z.strictObject({
  question: z.string().min(1, { message: 'Write the question' }).max(200),
  answer: z.string().min(1, { message: 'Write the answer' }).max(2000),
});

export const AccordionItems = z
  .array(AccordionItem)
  .min(1, { message: 'Add at least one question' })
  .max(ACCORDION_MAX_ITEMS, { message: `Add at most ${ACCORDION_MAX_ITEMS} questions` });

const AccordionSchema = blockSchema(
  {
    items: AccordionItems,
    allowMultiple: z.boolean().default(false),
    openItem: z.number().int().min(1).max(ACCORDION_MAX_ITEMS).optional(),
  },
  BASE,
);

type Def = Omit<BlockDefinition, 'type'> & { type: LayoutType };
const def = (d: Def) => d as unknown as BlockDefinition;

export const layoutDefinitions: Record<LayoutType, BlockDefinition> = {
  Accordion: def({
    type: 'Accordion',
    label: 'Accordion',
    category: 'layout',
    description:
      'Questions that open to show their answers, for FAQs. 1 to 30 items, each with a question and a plain-text answer. By default one answer is open at a time; allowMultiple lets several stay open. openItem is the number (from 1) of the question open at the start.',
    schema: AccordionSchema,
    defaults: {
      items: [
        { question: 'How do I order?', answer: 'Add a product to the cart and check out.' },
        { question: 'How long does delivery take?', answer: 'From 1 to 3 days.' },
        { question: 'Can I return an item?', answer: 'Yes, within 14 days.' },
      ],
      allowMultiple: false,
    },
    examples: [
      {
        items: [
          { question: 'How do I order?', answer: 'Add a product to the cart and check out.' },
          { question: 'How long does delivery take?', answer: 'From 1 to 3 days.' },
        ],
        allowMultiple: false,
        openItem: 1,
      },
    ],
  }),
};
