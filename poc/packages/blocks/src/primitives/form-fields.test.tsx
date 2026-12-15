import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { validateTree, type PageNode } from '@msf/block-schema';
import { Checkbox } from './checkbox';
import { Input } from './input';
import { Select } from './select';
import { Switcher } from './switcher';

// A reminder for the Form block (phase 8): until then the fields only draw, and nothing sends them anywhere.
describe('form fields outside a Form', () => {
  const fields = [
    renderToStaticMarkup(<Input id="a" name="email" />),
    renderToStaticMarkup(<Select id="b" name="size" options={['S', 'M']} />),
    renderToStaticMarkup(<Checkbox id="c" name="agree" label="Agree" />),
    renderToStaticMarkup(<Switcher id="d" name="pick" options={['S', 'M']} />),
  ];

  it('draw no form element and no submit address', () => {
    for (const out of fields) {
      expect(out).not.toMatch(/<form|formaction|action=|type="submit"/);
    }
  });

  it('may share a field name for now', () => {
    const tree = [
      { type: 'Input', props: { id: 'a', name: 'same' } },
      { type: 'Select', props: { id: 'b', name: 'same', options: ['S', 'M'] } },
    ] as PageNode[];
    expect(validateTree(tree)).toEqual([]);
  });
});
