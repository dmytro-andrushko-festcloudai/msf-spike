import { node, section } from './node';

// A photo needs a library image the new site does not have yet, so the band is a colour fill; a person adds a background in Styles.
// The button takes the page colours, which contrast with the band for any theme, instead of a variant that may match the primary.
export const heroSection = () =>
  section('HeroSection', { padding: '96px 24px', horizontalAlign: 'center', bgColor: 'var(--color-primary-default)', adaptive: { tablet: { padding: '72px 24px' }, mobile: { padding: '56px 16px' } } }, [
    node('Stack', { direction: 'column', gap: '16px', widthMode: 'fill', horizontalAlign: 'center' }, [
      node('Text', { text: 'Welcome to our store', variant: 'h1', align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' }),
      node('Text', { text: 'Quality goods delivered across the country.', variant: 'body', align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' }),
      node('Button', { label: 'To the catalog', href: '/catalog', variant: 'secondary', size: 'lg', bgColor: 'var(--color-bg)', customCss: 'color: var(--color-text);' }),
    ]),
  ]);
