import { node, section } from './node';

export const heroSection = () =>
  section('HeroSection', { padding: '0', customCss: '& { position: relative; overflow: hidden }' }, [
    node('Image', {
      src: '/placeholder.png',
      alt: '',
      fit: 'cover',
      customCss: '& { position: absolute; top: 0; left: 0; width: 100%; height: 100%; z-index: 0 }',
    }),
    node(
      'Stack',
      {
        direction: 'column',
        gap: '16px',
        padding: '96px 24px',
        horizontalAlign: 'center',
        customCss: '& { position: relative; z-index: 1 }',
      },
      [
        node('Text', { text: 'Ласкаво просимо до нашого магазину', variant: 'h1', align: 'center', color: 'var(--color-text)' }),
        node('Text', { text: 'Якісні товари з доставкою по всій Україні.', variant: 'body', align: 'center', color: 'var(--color-text)' }),
        node('Button', { label: 'До каталогу', href: '/catalog', variant: 'primary', size: 'lg', type: 'link' }),
      ],
    ),
  ]);
