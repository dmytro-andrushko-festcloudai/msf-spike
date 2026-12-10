import { node, section } from './node';

export const splitSection = () =>
  section('SplitSection', { padding: '48px 24px' }, [
    node(
      'Stack',
      { direction: 'row', gap: '32px', widthMode: 'fill', verticalAlign: 'center', adaptive: { mobile: { direction: 'column' } } },
      [
        node('Image', { src: '/block-assets/placeholder-16x9.svg', alt: 'Placeholder image', fit: 'cover', widthMode: 'fill', aspectRatio: '16/9' }),
        node('Stack', { direction: 'column', gap: '16px', widthMode: 'fill' }, [
          node('Text', { text: 'About our store', variant: 'h2' }),
          node('Text', { text: 'Tell your story, your values and what sets you apart.', variant: 'body' }),
          node('Button', { label: 'Learn more', href: '/about', variant: 'primary', size: 'md', type: 'link' }),
        ]),
      ],
    ),
  ]);
