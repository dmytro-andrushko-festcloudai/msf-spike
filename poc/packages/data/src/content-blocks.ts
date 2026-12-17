import { blockDefinitions, type PageNode } from '@msf/block-schema';

type Props = Record<string, unknown>;

/** A block with the values its schema fills in, so a published copy reads back unchanged. */
export const made = (type: PageNode['type'], { id, ...own }: Props = {}): PageNode => ({
  type,
  props: { ...(id === undefined ? {} : { id }), ...(blockDefinitions[type].schema.parse(own) as object) } as PageNode['props'],
});

const idOf = (base: string | undefined, part: string): Props => (base === undefined ? {} : { id: `${base}-${part}` });

export interface HeroCall {
  label: string;
  href: string;
}

/** The opening band of a page: a heading, a line under it and an optional button, on the primary colour. */
export function hero(id: string | undefined, title: string, subtitle: string, call?: HeroCall): PageNode {
  const onPrimary = { align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' };
  return made('HeroSection', {
    ...(id === undefined ? {} : { id }),
    as: 'section',
    direction: 'column',
    gap: '16px',
    padding: '96px 24px',
    horizontalAlign: 'center',
    bgColor: 'var(--color-primary-default)',
    adaptive: { tablet: { padding: '72px 24px' }, mobile: { padding: '56px 16px' } },
    children: [
      made('Text', { ...idOf(id, 'title'), text: title, variant: 'h1', ...onPrimary }),
      made('Text', { ...idOf(id, 'subtitle'), text: subtitle, variant: 'body', ...onPrimary }),
      ...(call
        ? [made('Button', { ...idOf(id, 'cta'), label: call.label, href: call.href, variant: 'secondary', size: 'lg', bgColor: 'var(--color-bg)', customCss: 'color: var(--color-text);' })]
        : []),
    ],
  });
}

/** A heading and paragraphs; a blank line in `body` starts a new paragraph. */
export function textSection(id: string | undefined, heading: string, body: string): PageNode {
  const paragraphs = body.split(/\n{2,}/).filter((p) => p.trim() !== '');
  return made('TextSection', {
    ...(id === undefined ? {} : { id }),
    as: 'section',
    direction: 'column',
    gap: '16px',
    padding: '48px 24px',
    maxWidth: '720px',
    margin: '0 auto',
    adaptive: { mobile: { padding: '32px 16px' } },
    children: [
      made('Text', { ...idOf(id, 'heading'), text: heading, variant: 'h2', widthMode: 'fill' }),
      ...paragraphs.map((p, i) => made('Text', { ...idOf(id, `text-${i + 1}`), text: p, variant: 'body', widthMode: 'fill' })),
    ],
  });
}

export interface InfoSection {
  heading: string;
  /** Paragraphs shown one under another. */
  paragraphs: string[];
  /** A link to another page of the same site, shown under the paragraphs. */
  link?: { text: string; href: string };
}

/** A page title and titled sections (a heading, paragraphs and an optional link each), for the shop's information pages. */
export function infoSections(id: string, title: string, sections: InfoSection[]): PageNode {
  return made('TextSection', {
    id,
    as: 'section',
    direction: 'column',
    gap: '16px',
    padding: '48px 24px',
    maxWidth: '720px',
    margin: '0 auto',
    adaptive: { mobile: { padding: '32px 16px' } },
    children: [
      made('Text', { id: `${id}-title`, text: title, variant: 'h1', widthMode: 'fill' }),
      ...sections.flatMap((section, i) => [
        made('Text', { id: `${id}-s${i + 1}-heading`, text: section.heading, variant: 'h2', widthMode: 'fill' }),
        ...section.paragraphs.map((p, j) => made('Text', { id: `${id}-s${i + 1}-text-${j + 1}`, text: p, variant: 'body', widthMode: 'fill' })),
        ...(section.link ? [made('Link', { id: `${id}-s${i + 1}-link`, text: section.link.text, href: section.link.href })] : []),
      ]),
    ],
  });
}

export interface ContactFormTexts {
  heading: string;
  intro: string;
  name: string;
  email: string;
  message: string;
  consent: string;
  send: string;
  formName?: string;
}

/** A heading and a ready contact form: the same blocks as the Contact form section. */
export function contactForm(id: string | undefined, t: ContactFormTexts): PageNode {
  const fill = { widthMode: 'fill' };
  return made('ContactSection', {
    ...(id === undefined ? {} : { id }),
    as: 'section',
    direction: 'column',
    gap: '16px',
    padding: '48px 24px',
    maxWidth: '640px',
    margin: '0 auto',
    adaptive: { mobile: { padding: '32px 16px' } },
    children: [
      made('Text', { ...idOf(id, 'heading'), text: t.heading, variant: 'h2', ...fill }),
      made('Text', { ...idOf(id, 'intro'), text: t.intro, variant: 'body', ...fill }),
      made('Form', {
        ...idOf(id, 'form'),
        displayName: t.formName ?? t.heading,
        direction: 'column',
        gap: '16px',
        ...fill,
        children: [
          made('Input', { ...idOf(id, 'name'), name: 'name', label: t.name, type: 'text', required: true, ...fill }),
          made('Input', { ...idOf(id, 'email'), name: 'email', label: t.email, type: 'email', required: true, ...fill }),
          made('Input', { ...idOf(id, 'message'), name: 'message', label: t.message, type: 'text', multiline: true, rows: 4, ...fill }),
          made('Checkbox', { ...idOf(id, 'consent'), name: 'consent', label: t.consent, required: true }),
          made('Button', { ...idOf(id, 'send'), label: t.send, action: 'submit', variant: 'primary', size: 'lg' }),
        ],
      }),
    ],
  });
}
