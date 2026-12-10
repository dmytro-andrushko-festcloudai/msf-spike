import { node, section } from './node';

const card = (title: string, body: string) =>
  node('Stack', { direction: 'column', gap: '12px', widthMode: 'fill', minWidth: '240px' }, [
    node('Image', { src: '/block-assets/placeholder-16x9.svg', alt: 'Placeholder image', fit: 'cover', aspectRatio: '16/9' }),
    node('Text', { text: title, variant: 'h3' }),
    node('Text', { text: body, variant: 'body' }),
  ]);

export const featuresSection = () =>
  section('FeaturesSection', { gap: '24px', padding: '48px 24px' }, [
    node('Text', { text: 'Why choose us', variant: 'h2', align: 'center' }),
    node('Stack', { direction: 'row', wrap: true, gap: '24px', widthMode: 'fill' }, [
      card('Fast delivery', 'We ship orders the day they are paid.'),
      card('Quality guarantee', 'We refund the money if the product does not fit.'),
      card('24/7 support', 'We answer questions at any time.'),
    ]),
  ]);
