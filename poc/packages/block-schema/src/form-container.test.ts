import { describe, expect, it } from 'vitest';
import { FORM_TYPES, blockDefinitions, fieldNameFromLabel, validatePage, type PageNode } from './index';

let n = 0;
const id = () => `n${++n}`;
const node = (type: string, props: Record<string, unknown> = {}): PageNode => ({ type, props: { id: id(), ...props } }) as PageNode;
const field = (name: string, extra: Record<string, unknown> = {}) => node('Input', { name, label: name, ...extra });
const send = (extra: Record<string, unknown> = {}) => node('Button', { label: 'Send', action: 'submit', ...extra });
const form = (children: PageNode[], extra: Record<string, unknown> = {}) => node('Form', { displayName: 'Contact', children, ...extra });
const page = (content: PageNode[]) => ({ root: { props: {} }, content });
const messages = (content: PageNode[]) => {
  const r = validatePage(page(content));
  return r.ok ? [] : r.issues.map((i) => i.message);
};
const valid = (content: PageNode[]) => messages(content).length === 0;

describe('the Form block', () => {
  it('is a form-category container, first in the list of form blocks', () => {
    expect(FORM_TYPES[0]).toBe('Form');
    expect(blockDefinitions.Form.category).toBe('forms');
    expect(blockDefinitions.Form.description).toMatch(/children/i);
  });

  it('is valid with a name, a field and a Send button, and fills in the two messages', () => {
    const content = [form([field('email'), send()])];
    expect(valid(content)).toBe(true);
    const r = validatePage(page(content));
    expect(r.ok && r.data.content[0]!.props).toMatchObject({
      successMessage: 'Thank you! We will contact you soon.',
      errorMessage: 'Something went wrong. Please try again.',
    });
  });

  it('needs a name, so the owner can tell the messages apart', () => {
    expect(messages([form([field('a'), send()], { displayName: '' })])).toContain('Give the form a name so you can tell its messages apart');
    const bare = node('Form', { children: [field('a'), send()] });
    expect(valid([bare])).toBe(false);
  });

  it('takes a page of this site to go to, and nothing else', () => {
    for (const ok of ['/', '/contact', '/thank-you']) expect(valid([form([field('a'), send()], { redirectTo: ok })]), ok).toBe(true);
    for (const bad of ['//evil.test', '/\\evil.test', 'https://evil.test/', 'javascript:alert(1)', 'contact', '/a b', '/a?x=1', '/a#x']) {
      expect(valid([form([field('a'), send()], { redirectTo: bad })]), bad).toBe(false);
    }
  });

  it('has no property that could point the form somewhere else', () => {
    for (const key of ['action', 'href', 'method', 'target']) expect(valid([form([field('a'), send()], { [key]: 'https://evil.test/' })]), key).toBe(false);
  });
});

describe('the Send button', () => {
  it('only works inside a form', () => {
    expect(messages([send()])).toContain('A submit button must be inside a form');
    expect(messages([node('Stack', { children: [send()] })])).toContain('A submit button must be inside a form');
  });

  it('works at any depth inside a form', () => {
    expect(valid([form([node('Stack', { children: [field('a'), node('Grid', { children: [send()] })] })])])).toBe(true);
  });

  it('is a button: no other block can submit', () => {
    expect(messages([form([field('a'), send(), node('Stack', { action: 'submit', children: [] })])])).toContain('Only a button can submit a form');
  });

  it('is exactly one per form', () => {
    expect(messages([form([field('a')])])).toContain('Add a Send button');
    expect(messages([form([field('a'), send(), send()])])).toContain('A form can have only one Send button');
  });

  it('may sit in a second form, one each', () => {
    expect(valid([form([field('a'), send()]), form([field('b'), send()], { displayName: 'Other' })])).toBe(true);
  });
});

describe('what a form may hold', () => {
  it('needs a field', () => {
    expect(messages([form([send()])])).toContain('Add at least one field to the form');
  });

  it('takes the field blocks of the palette', () => {
    const children = [
      field('a'),
      node('Select', { name: 'size', options: ['S', 'M'] }),
      node('Checkbox', { name: 'agree', label: 'I agree', required: true }),
      node('Switcher', { name: 'pick', options: ['a', 'b'] }),
      send(),
    ];
    expect(valid([form(children)])).toBe(true);
  });

  it('has at most 20 fields', () => {
    const many = Array.from({ length: 21 }, (_, i) => field(`f${i}`));
    expect(messages([form([...many, send()])])).toContain('A form can have at most 20 fields');
    expect(valid([form([...many.slice(0, 20), send()])])).toBe(true);
  });

  it('keeps every field name different, wherever the fields sit', () => {
    const dup = form([field('email'), node('Stack', { children: [field('email')] }), send()]);
    expect(messages([dup])).toContain('Another field in this form has the same name; change it under Advanced');
  });

  it('lets two forms use the same field names', () => {
    expect(valid([form([field('email'), send()]), form([field('email'), send()], { displayName: 'Other' })])).toBe(true);
  });

  it('refuses a form inside a form', () => {
    expect(messages([form([field('a'), form([field('b'), send()], { displayName: 'Inner' }), send()])])).toContain('A form cannot be placed inside another form');
  });

  it('refuses a form inside a clickable block', () => {
    expect(messages([node('Stack', { href: '/x', children: [form([field('a'), send()])] })])).toContain('A clickable container cannot hold buttons, links or inputs');
  });

  it.each(['List', 'ProductList', 'Cart', 'Iframe'])('refuses %s inside a form', (type) => {
    const child = type === 'List' ? node('List', { items: [], children: [] }) : type === 'Cart' ? node('Cart', { view: 'cart' }) : type === 'Iframe' ? node('Iframe', { url: 'https://player.vimeo.com/video/1', title: 'Video' }) : node(type);
    expect(messages([form([field('a'), child, send()])])).toContain('A list, product list, cart or embedded frame cannot be placed in a form');
  });

  it('has at most five on a page', () => {
    const forms = Array.from({ length: 6 }, (_, i) => form([field('a'), send()], { displayName: `F${i}` }));
    expect(messages(forms)).toContain('A page can have at most 5 forms');
    expect(valid(forms.slice(0, 5))).toBe(true);
  });

  it('has no password or file field to add', () => {
    expect(valid([form([field('a', { type: 'password' }), send()])])).toBe(false);
    expect(valid([form([field('a', { type: 'file' }), send()])])).toBe(false);
  });
});

describe('fieldNameFromLabel', () => {
  it('turns a label into a name in Latin letters', () => {
    expect(fieldNameFromLabel('Your name', [])).toBe('your_name');
    expect(fieldNameFromLabel('  E-mail address! ', [])).toBe('e_mail_address');
  });

  it('falls back to a plain name when the label has no Latin letters', () => {
    expect(fieldNameFromLabel('\u0406\u043c\u2019\u044f', [])).toBe('field');
    expect(fieldNameFromLabel('123', [])).toBe('field_123');
  });

  it('keeps names different inside a form', () => {
    expect(fieldNameFromLabel('Name', ['name'])).toBe('name_2');
    expect(fieldNameFromLabel('Name', ['name', 'name_2'])).toBe('name_3');
  });

  it('stays within the length a field name may have', () => {
    expect(fieldNameFromLabel('a'.repeat(200), []).length).toBeLessThanOrEqual(64);
  });
});
