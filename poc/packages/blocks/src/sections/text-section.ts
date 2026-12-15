import { node, section } from './node';

export const textSection = () =>
  section('TextSection', { gap: '16px', padding: '48px 24px', maxWidth: '720px', margin: '0 auto', adaptive: { mobile: { padding: '32px 16px' } } }, [
    node('Text', { text: 'Section heading', variant: 'h2', widthMode: 'fill' }),
    node('Text', { text: 'Add your text: a store description, delivery terms or any other important information.', variant: 'body', widthMode: 'fill' }),
  ]);
