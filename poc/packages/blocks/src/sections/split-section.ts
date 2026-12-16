import { stockByShape } from '@msf/block-schema';
import { node, section } from './node';

const PICTURE = stockByShape('wide')[3]!;

export const splitSection = () =>
  section('SplitSection', { padding: '48px 24px', adaptive: { mobile: { padding: '32px 16px' } } }, [
    node(
      'Stack',
      { direction: 'row', gap: '32px', widthMode: 'fill', verticalAlign: 'center', adaptive: { mobile: { direction: 'column' } } },
      [
        node('Image', { src: PICTURE.url, alt: PICTURE.label, fit: 'cover', widthMode: 'fill', aspectRatio: '16/9' }),
        node('Stack', { direction: 'column', gap: '16px', widthMode: 'fill' }, [
          node('Text', { text: 'About our store', variant: 'h2', widthMode: 'fill' }),
          node('Text', { text: 'Tell your story, your values and what sets you apart.', variant: 'body', widthMode: 'fill' }),
          node('Button', { label: 'Learn more', href: '/about', variant: 'primary', size: 'md' }),
        ]),
      ],
    ),
  ]);
