import { node, section } from './node';

// A photo background would need a bgImage field, which the node schema does not have; the colour fill looks the same in the editor and on the site.
// The button takes the page colours, which contrast with the band for any theme, instead of a variant that may match the primary.
export const heroSection = () =>
  section('HeroSection', { padding: '96px 24px', horizontalAlign: 'center', bgColor: 'var(--color-primary)' }, [
    node('Stack', { direction: 'column', gap: '16px', widthMode: 'fill', horizontalAlign: 'center' }, [
      node('Text', { text: 'Ласкаво просимо до нашого магазину', variant: 'h1', align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' }),
      node('Text', { text: 'Якісні товари з доставкою по всій Україні.', variant: 'body', align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' }),
      node('Button', { label: 'До каталогу', href: '/catalog', variant: 'secondary', size: 'lg', type: 'link', bgColor: 'var(--color-bg)', customCss: 'color: var(--color-text);' }),
    ]),
  ]);
