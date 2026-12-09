import { node, section } from './node';

export const ctaSection = () =>
  section(
    'CtaSection',
    { gap: '16px', padding: '64px 24px', horizontalAlign: 'center', bgColor: 'var(--color-primary)', borderRadius: '8px' },
    [
      node('Text', { text: 'Готові почати?', variant: 'h2', align: 'center', widthMode: 'fill', color: 'var(--color-on-primary)' }),
      node('Button', { label: 'Перейти до каталогу', href: '/catalog', variant: 'secondary', size: 'lg', type: 'link' }),
    ],
  );
