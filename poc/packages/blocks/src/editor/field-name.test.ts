import { describe, expect, it } from 'vitest';
import type { PageNode } from '@msf/block-schema';
import { fieldsNear, nameForField } from './field-name';

const sibling = (id: string, name: string) => ({ props: { id, name } });

describe('nameForField', () => {
  it('makes a name from the label while the field still has its starting name', () => {
    expect(nameForField({ id: 'a', name: 'field', label: 'Your name' }, [])).toEqual({ id: 'a', name: 'your_name', label: 'Your name' });
    expect(nameForField({ id: 'a', name: 'choice', label: 'Size' }, [])?.name).toBe('size');
    expect(nameForField({ id: 'a', name: 'agree', label: 'I agree' }, [])?.name).toBe('i_agree');
  });

  it('keeps the name when the label changes later, so the messages keep their columns', () => {
    expect(nameForField({ id: 'a', name: 'your_name', label: 'Full name' }, [])).toBeUndefined();
  });

  it('does nothing without a label', () => {
    expect(nameForField({ id: 'a', name: 'field' }, [])).toBeUndefined();
    expect(nameForField({ id: 'a', name: 'field', label: '  ' }, [])).toBeUndefined();
  });

  it('keeps the names of one form different', () => {
    expect(nameForField({ id: 'b', name: 'field', label: 'Name' }, [sibling('a', 'name')])?.name).toBe('name_2');
  });

  it('does not count the field itself', () => {
    expect(nameForField({ id: 'a', name: 'field', label: 'Name' }, [sibling('a', 'name')])?.name).toBe('name');
  });
});

describe('fieldsNear', () => {
  const field = (id: string, name: string) => ({ type: 'Input', props: { id, name } }) as unknown as PageNode;
  const box = (type: string, id: string, children: PageNode[]) => ({ type, props: { id, children } }) as unknown as PageNode;

  it('gives every field of the form, however deep, but not the field itself', () => {
    const page = [box('Form', 'f', [field('a', 'one'), box('Stack', 's', [field('b', 'two')])]), field('out', 'outside')];
    expect(fieldsNear(page, 'b').map((f) => f.props.id)).toEqual(['a', 'b']);
  });

  it('gives the neighbours of a field that is not in a form, and nothing for one at the top of the page', () => {
    const page = [box('Stack', 's', [field('a', 'one'), field('b', 'two')]), field('top', 'x')];
    expect(fieldsNear(page, 'a').map((f) => f.props.id)).toEqual(['a', 'b']);
    expect(fieldsNear(page, 'top')).toEqual([]);
  });
});
