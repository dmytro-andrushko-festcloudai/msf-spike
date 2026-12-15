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
