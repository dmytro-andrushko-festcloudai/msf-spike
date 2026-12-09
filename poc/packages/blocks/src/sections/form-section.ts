import { node, section } from './node';

// The section root keeps as="section" like every section; the form is the Stack inside it.
export const formSection = () =>
  section('FormSection', { padding: '48px 24px', horizontalAlign: 'center' }, [
    node('Stack', { as: 'form', direction: 'column', gap: '16px', widthMode: 'fill', maxWidth: '480px' }, [
      node('Text', { text: 'Напишіть нам', variant: 'h2' }),
      node('Input', { name: 'name', label: 'Ваше імʼя', type: 'text', required: true }),
      node('Input', { name: 'email', label: 'Email', type: 'email', placeholder: 'name@example.com', required: true }),
      node('Input', { name: 'message', label: 'Повідомлення', type: 'textarea', required: false }),
      node('Button', { label: 'Надіслати', variant: 'primary', size: 'md', type: 'submit' }),
    ]),
  ]);
