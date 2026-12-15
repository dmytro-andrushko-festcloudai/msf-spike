import { node, section } from './node';

export const contactSection = () =>
  section('ContactSection', { gap: '16px', padding: '48px 24px', maxWidth: '640px', margin: '0 auto', adaptive: { mobile: { padding: '32px 16px' } } }, [
    node('Text', { text: 'Get in touch', variant: 'h2', widthMode: 'fill' }),
    node('Text', { text: 'Leave your details and we will get back to you.', variant: 'body', widthMode: 'fill' }),
    node('Form', { displayName: 'Contact form', direction: 'column', gap: '16px', widthMode: 'fill' }, [
      node('Input', { name: 'name', label: 'Your name', type: 'text', required: true, widthMode: 'fill' }),
      node('Input', { name: 'email', label: 'Your email', type: 'email', required: true, widthMode: 'fill' }),
      node('Input', { name: 'message', label: 'Message', type: 'text', multiline: true, rows: 4, widthMode: 'fill' }),
      node('Checkbox', { name: 'consent', label: 'I agree to be contacted about my request', required: true }),
      node('Button', { label: 'Send', action: 'submit', variant: 'primary', size: 'lg' }),
    ]),
  ]);
