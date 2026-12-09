import { node, section } from './node';

export const splitSection = () =>
  section('SplitSection', { padding: '48px 24px' }, [
    node(
      'Stack',
      { direction: 'row', gap: '32px', widthMode: 'fill', verticalAlign: 'center', adaptive: { mobile: { direction: 'column' } } },
      [
        node('Image', { src: '/block-assets/placeholder-16x9.svg', alt: 'Умовне зображення', fit: 'cover', widthMode: 'fill', aspectRatio: '16/9' }),
        node('Stack', { direction: 'column', gap: '16px', widthMode: 'fill' }, [
          node('Text', { text: 'Про наш магазин', variant: 'h2' }),
          node('Text', { text: 'Розкажіть про свою історію, цінності та те, чим ви відрізняєтесь від інших.', variant: 'body' }),
          node('Button', { label: 'Дізнатися більше', href: '/about', variant: 'primary', size: 'md', type: 'link' }),
        ]),
      ],
    ),
  ]);
