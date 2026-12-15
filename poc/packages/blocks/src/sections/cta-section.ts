import { node, section } from './node';

export const ctaSection = () =>
  section(
    'CtaSection',
    { gap: '16px', padding: '64px 24px', horizontalAlign: 'center', bgColor: 'var(--color-primary-default)', borderRadius: '8px', adaptive: { tablet: { padding: '52px 24px' }, mobile: { padding: '40px 16px' } } },
    [
      node('Text', { text: 'Ready to start?', variant: 'h2', align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' }),
      node('Button', { label: 'Go to the catalog', href: '/catalog', variant: 'secondary', size: 'lg' }),
    ],
  );
