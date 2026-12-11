import type { PageNode } from '@msf/block-schema';

export const PAGE_TEMPLATE_CATEGORIES = [
  'About',
  'Services',
  'Lists',
  'Portfolio & Galleries',
  'Contact',
  'Legal',
  'Landing / Promo',
  '404',
] as const;

export type PageTemplateCategory = (typeof PAGE_TEMPLATE_CATEGORIES)[number];

/** The storefront answers unknown addresses with the published page at this slug. */
export const NOT_FOUND_SLUG = '404';

export interface PageTemplate {
  id: string;
  title: string;
  category: PageTemplateCategory;
  description: string;
  /** Set when the page only works at this address; otherwise the slug comes from the title. */
  slug?: string;
  /** The page's own blocks: the site's header and footer are added around them like on any page. Ids are given on use. */
  blocks: PageNode[];
}

type Props = Record<string, unknown>;

const block = (type: PageNode['type'], props: Props): PageNode => ({ type, props: props as PageNode['props'] });

const photo = (id: string) => `https://images.unsplash.com/photo-${id}?w=800`;
const PHOTOS = ['1595981267035-7b04ca84a82d', '1517701550927-30cf4ba1dba5', '1514228742587-6b1558fcca3d'].map(photo);

const banner = (title: string, subtitle: string, ctaLabel?: string, ctaHref = '/contact') =>
  block('Banner', { title, subtitle, ...(ctaLabel ? { ctaLabel, ctaHref } : {}) });
const richText = (heading: string, body: string) => block('RichText', { heading, body });
const faq = (...items: [string, string][]) => block('Faq', { items: items.map(([question, answer]) => ({ question, answer })) });
const contactForm = (title: string, submitLabel: string) => block('ContactForm', { title, submitLabel });
const text = (value: string, variant: 'h2' | 'h3' | 'body') => block('Text', { text: value, variant, align: 'center' });

const section = (type: PageNode['type'], children: PageNode[]) =>
  block(type, { as: 'section', direction: 'column', gap: '24px', padding: '48px 24px', children });
const columns = (children: PageNode[]) =>
  block('Stack', { as: 'div', direction: 'row', gap: '24px', adaptive: { mobile: { direction: 'column' } }, children });
const column = (children: PageNode[]) => block('Stack', { as: 'div', direction: 'column', gap: '12px', width: '100%', children });

const cards = (heading: string, items: [string, string][]) =>
  section('FeaturesSection', [text(heading, 'h2'), columns(items.map(([title, body]) => column([text(title, 'h3'), text(body, 'body')])))]);
const gallery = (heading: string) =>
  section('FeaturesSection', [
    text(heading, 'h2'),
    columns(PHOTOS.map((src, i) => column([block('Image', { src, alt: `Work ${i + 1}`, fit: 'cover', aspectRatio: '1/1' })]))),
  ]);
const cta = (heading: string, label: string) =>
  section('CtaSection', [
    text(heading, 'h2'),
    block('Button', { label, href: '/contact', variant: 'primary', size: 'lg', type: 'link' }),
  ]);

const template = (id: string, category: PageTemplateCategory, title: string, description: string, blocks: PageNode[]): PageTemplate => ({
  id,
  category,
  title,
  description,
  blocks,
});

export const PAGE_TEMPLATES: readonly PageTemplate[] = [
  template('about-story', 'About', 'Our story', 'A banner, the story of the company and an invitation to get in touch.', [
    banner('Our story', 'Who we are and why we started'),
    richText('How it began', 'Tell visitors how the company started.\n\nSay what you care about and what makes your work different.'),
    cta('Want to know more?', 'Contact us'),
  ]),
  template('about-team', 'About', 'Team', 'A short introduction and three people with their roles.', [
    richText('Meet the team', 'The people behind the work.'),
    cards('Our people', [
      ['Name Surname', 'Founder'],
      ['Name Surname', 'Designer'],
      ['Name Surname', 'Customer care'],
    ]),
  ]),
  template('services-overview', 'Services', 'Services', 'Three services side by side and a call to action.', [
    banner('Our services', 'What we can do for you', 'Ask for a quote'),
    cards('What we offer', [
      ['Consulting', 'We look at your task and suggest a way to solve it.'],
      ['Delivery', 'We bring your order where you need it.'],
      ['Support', 'We stay in touch after the purchase.'],
    ]),
    cta('Ready to start?', 'Contact us'),
  ]),
  template('services-pricing', 'Services', 'Pricing', 'Three plans and answers about payment.', [
    cards('Choose a plan', [
      ['Basic', 'For a first order. Price on request.'],
      ['Standard', 'For regular customers. Price on request.'],
      ['Premium', 'With priority support. Price on request.'],
    ]),
    faq(['Can I change the plan?', 'Yes, at any time.'], ['How do I pay?', 'By card or bank transfer.']),
  ]),
  template('lists-faq', 'Lists', 'FAQ', 'Questions and answers.', [
    richText('Frequently asked questions', 'Short answers to what customers ask most.'),
    faq(
      ['How do I order?', 'Add a product to the cart and check out.'],
      ['How long does delivery take?', 'From one to three days.'],
      ['Can I return a purchase?', 'Yes, within fourteen days.'],
    ),
  ]),
  template('lists-steps', 'Lists', 'How it works', 'Three numbered steps.', [
    banner('How it works', 'Three steps from request to result'),
    cards('The steps', [
      ['1. Tell us', 'Describe what you need.'],
      ['2. We prepare', 'We agree the details and the price.'],
      ['3. You receive', 'We deliver and follow up.'],
    ]),
  ]),
  template('gallery-grid', 'Portfolio & Galleries', 'Gallery', 'A grid of three pictures.', [
    richText('Gallery', 'A few pictures of our work.'),
    gallery('Recent work'),
  ]),
  template('gallery-portfolio', 'Portfolio & Galleries', 'Portfolio', 'A banner, pictures and a call to action.', [
    banner('Portfolio', 'Selected projects'),
    gallery('Projects'),
    cta('Have a project in mind?', 'Get in touch'),
  ]),
  template('contact-form', 'Contact', 'Contact us', 'Contact details and a form.', [
    richText('Contact us', 'Phone: +380 00 000 00 00\n\nEmail: hello@example.com'),
    contactForm('Write to us', 'Send'),
  ]),
  template('contact-visit', 'Contact', 'Visit us', 'Address, opening hours and a form.', [
    banner('Visit us', 'Come and see the products in person'),
    cards('Find us', [
      ['Address', 'Street, building, city'],
      ['Opening hours', 'Mon-Fri 10:00-19:00'],
      ['Phone', '+380 00 000 00 00'],
    ]),
    contactForm('Ask before you come', 'Send'),
  ]),
  template('legal-privacy', 'Legal', 'Privacy policy', 'Headings and text for a privacy policy.', [
    richText('Privacy policy', 'Say which data you collect and why.'),
    richText('Your rights', 'Say how a visitor can see, correct or delete their data.'),
  ]),
  template('legal-terms', 'Legal', 'Terms of service', 'Headings and text for terms of service.', [
    richText('Terms of service', 'Describe the rules of using the site and buying from it.'),
    richText('Payment and returns', 'Describe how payment and returns work.'),
  ]),
  template('promo-launch', 'Landing / Promo', 'Coming soon', 'A banner and a form to collect contacts.', [
    banner('Launching soon', 'Leave your contacts and we will tell you first', 'Leave a request', '/'),
    contactForm('Leave a request', 'Send'),
  ]),
  template('promo-sale', 'Landing / Promo', 'Sale', 'A hero, three reasons to buy and a call to action.', [
    section('HeroSection', [text('Seasonal sale', 'h2'), text('Up to 30% off for a limited time', 'body')]),
    cards('Why buy now', [
      ['Lower prices', 'Discounts across the collection.'],
      ['In stock', 'Ships within a day.'],
      ['Easy returns', 'Fourteen days to decide.'],
    ]),
    cta('Do not miss it', 'Contact us'),
  ]),
  {
    ...template('not-found', '404', 'Page not found', 'Shown for addresses that do not exist, once published.', [
      section('FeaturesSection', [
        text('404', 'h2'),
        text('This page does not exist or has moved.', 'body'),
        block('Button', { label: 'Back to the home page', href: '/', variant: 'primary', size: 'lg', type: 'link' }),
      ]),
    ]),
    slug: NOT_FOUND_SLUG,
  },
];

/** The template's blocks with ids unique within a page. */
export function templateBlocks(template: PageTemplate): PageNode[] {
  let n = 0;
  const withId = (node: PageNode): PageNode => {
    const props = node.props as Props;
    return {
      ...node,
      props: {
        ...structuredClone(props),
        id: `${node.type.toLowerCase()}-${++n}`,
        ...(Array.isArray(props.children) ? { children: (props.children as PageNode[]).map(withId) } : {}),
      } as unknown as PageNode['props'],
    };
  };
  return template.blocks.map(withId);
}
