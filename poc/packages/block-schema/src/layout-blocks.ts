import { z } from 'zod';
import type { BlockDefinition } from './blocks';
import { BASE } from './base-blocks';
import { Href } from './href';
import { SizeValue } from './layout';
import { MediaUrl } from './media-url';
import { adaptive, blockSchema } from './props';

/** The containers that come after Stack and Grid. Those two are primitives in `primitives.ts`. */
export const LAYOUT_TYPES = ['Accordion', 'Modal', 'Carousel', 'List'] as const;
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

const ModalSchema = blockSchema(
  {
    label: z.string().max(120).optional(),
    size: z.enum(['sm', 'md', 'lg']).default('md'),
    closeOnBackdrop: z.boolean().default(true),
    openAtStart: z.boolean().default(false),
    children: z.array(z.unknown()),
  },
  BASE,
);

export const CAROUSEL_MAX_SLIDES_PER_VIEW = 6;

const SlidesPerView = z
  .number()
  .int({ message: 'Slides on screen: a whole number from 1 to 6' })
  .min(1, { message: 'Slides on screen: a whole number from 1 to 6' })
  .max(CAROUSEL_MAX_SLIDES_PER_VIEW, { message: 'Slides on screen: a whole number from 1 to 6' });

const CarouselSchema = blockSchema(
  {
    slidesPerView: adaptive(SlidesPerView.default(3)),
    gap: adaptive(SizeValue.optional()),
    arrows: z.boolean().default(true),
    dots: z.boolean().default(true),
    children: z.array(z.unknown()),
  },
  BASE,
);

const slide = (id: string, n: number) => ({
  type: 'Stack',
  props: {
    id,
    padding: '32px',
    bgColor: '#eef2f7',
    children: [{ type: 'Text', props: { id: `${id}-text`, text: `Slide ${n}`, variant: 'h3', align: 'center' } }],
  },
});

export const LIST_MAX_ITEMS = 100;
export const LIST_MAX_PAGE_SIZE = 50;

const ListItem = z.strictObject({
  title: z.string().min(1, { message: 'Write the title' }).max(120),
  text: z.string().max(500).optional(),
  image: MediaUrl.optional(),
  href: Href.optional(),
});

export const ListItems = z.array(ListItem).max(LIST_MAX_ITEMS, { message: `Add at most ${LIST_MAX_ITEMS} items` });

const ListSchema = blockSchema(
  {
    items: ListItems.default([]),
    pageSize: z
      .number()
      .int({ message: 'Items per page: a whole number from 1 to 50' })
      .min(1, { message: 'Items per page: a whole number from 1 to 50' })
      .max(LIST_MAX_PAGE_SIZE, { message: 'Items per page: a whole number from 1 to 50' })
      .default(6),
    pagination: z.boolean().default(false),
    emptyText: z.string().max(120).optional(),
    children: z.array(z.unknown()),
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
  Modal: def({
    type: 'Modal',
    label: 'Popup',
    category: 'layout',
    description:
      'A popup window over the page that holds other blocks (children). It is opened by a click on another block (a button, link, image or container) set to open it by this popup\'s id, and has a built-in close button. size is sm, md or lg; closeOnBackdrop closes it on a click outside; openAtStart opens it when the page loads (only one popup may). label is the name for screen readers. Its content is not in the page HTML (search engines do not see it) and does not show without script, so put nothing essential only in a popup.',
    schema: ModalSchema,
    defaults: { label: 'Popup', size: 'md', closeOnBackdrop: true, openAtStart: false, children: [] },
    examples: [
      {
        label: 'Subscribe',
        size: 'sm',
        closeOnBackdrop: true,
        openAtStart: true,
        children: [
          { type: 'Text', props: { id: 'popup-title', text: 'Join our newsletter', variant: 'h3' } },
          { type: 'Text', props: { id: 'popup-text', text: 'News and offers once a month.', variant: 'body' } },
        ],
      },
    ],
  }),
  Carousel: def({
    type: 'Carousel',
    label: 'Carousel',
    category: 'layout',
    description:
      'A row of slides (children) that the visitor scrolls sideways, with arrows and dots. slidesPerView is how many slides are visible at once (1 to 6), separately for tablet and mobile; gap is the space between slides; arrows and dots switch the controls off. Each block placed inside is one slide. Another block can scroll it by a click set to next or previous by this carousel\'s id.',
    schema: CarouselSchema,
    defaults: {
      slidesPerView: 3,
      gap: '16px',
      arrows: true,
      dots: true,
      adaptive: { tablet: { slidesPerView: 2 }, mobile: { slidesPerView: 1 } },
      children: [
        { type: 'Stack', props: { padding: '32px', bgColor: '#eef2f7', children: [{ type: 'Text', props: { text: 'Slide 1', variant: 'h3', align: 'center' } }] } },
        { type: 'Stack', props: { padding: '32px', bgColor: '#eef2f7', children: [{ type: 'Text', props: { text: 'Slide 2', variant: 'h3', align: 'center' } }] } },
        { type: 'Stack', props: { padding: '32px', bgColor: '#eef2f7', children: [{ type: 'Text', props: { text: 'Slide 3', variant: 'h3', align: 'center' } }] } },
      ],
    },
    examples: [
      {
        slidesPerView: 3,
        gap: '16px',
        arrows: true,
        dots: true,
        adaptive: { tablet: { slidesPerView: 2 }, mobile: { slidesPerView: 1 } },
        children: [slide('slide-1', 1), slide('slide-2', 2), slide('slide-3', 3), slide('slide-4', 4)],
      },
    ],
  }),
  List: def({
    type: 'List',
    label: 'List',
    category: 'layout',
    description:
      'Draws the blocks placed inside it (children, the template) once for every item. Each item has a title (required), text, a library picture (image) and a link (href), entered by hand: 0 to 100 items. pageSize is how many items show at once (1 to 50); pagination adds Previous and Next buttons; emptyText is shown when there are no items. Blocks of the template take their text and picture from the item.',
    schema: ListSchema,
    defaults: {
      items: [
        { title: 'First item', text: 'A short description.' },
        { title: 'Second item', text: 'A short description.' },
        { title: 'Third item', text: 'A short description.' },
      ],
      pageSize: 6,
      pagination: false,
      emptyText: 'Nothing here yet',
      children: [
        { type: 'Text', props: { text: 'Item title', variant: 'h3', source: 'item.title' } },
        { type: 'Text', props: { text: 'Item text', variant: 'body', source: 'item.text' } },
      ],
    },
    examples: [
      {
        items: [
          { title: 'First item', text: 'A short description.' },
          { title: 'Second item', text: 'A short description.' },
          { title: 'Third item', text: 'A short description.' },
        ],
        pageSize: 2,
        pagination: true,
        emptyText: 'Nothing here yet',
        children: [
          { type: 'Text', props: { id: 'list-title', text: 'Item title', variant: 'h3', source: 'item.title' } },
          { type: 'Text', props: { id: 'list-text', text: 'Item text', variant: 'body', source: 'item.text' } },
        ],
      },
    ],
  }),
};
