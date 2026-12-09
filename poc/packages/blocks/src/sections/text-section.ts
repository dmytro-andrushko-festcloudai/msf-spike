import { node, section } from './node';

export const textSection = () =>
  section('TextSection', { gap: '16px', padding: '48px 24px', maxWidth: '720px', horizontalAlign: 'center' }, [
    node('Text', { text: 'Заголовок розділу', variant: 'h2' }),
    node('Text', { text: 'Додайте свій текст: опис магазину, умови доставки чи будь-яка інша важлива інформація.', variant: 'body' }),
  ]);
