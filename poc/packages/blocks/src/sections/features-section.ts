import { node, section } from './node';

const card = (title: string, body: string) =>
  node('Stack', { direction: 'column', gap: '12px', widthMode: 'fill', minWidth: '240px' }, [
    node('Image', { src: '/placeholder.png', alt: title, fit: 'cover', aspectRatio: '4/3' }),
    node('Text', { text: title, variant: 'h3' }),
    node('Text', { text: body, variant: 'body' }),
  ]);

export const featuresSection = () =>
  section('FeaturesSection', { gap: '24px', padding: '48px 24px' }, [
    node('Text', { text: 'Чому обирають нас', variant: 'h2', align: 'center' }),
    node('Stack', { direction: 'row', wrap: true, gap: '24px' }, [
      card('Швидка доставка', 'Відправляємо замовлення в день оплати.'),
      card('Гарантія якості', 'Повертаємо кошти, якщо товар не підійшов.'),
      card('Підтримка 24/7', 'Відповідаємо на запитання в будь-який час.'),
    ]),
  ]);
