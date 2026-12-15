import { describe, expect, it } from 'vitest';
import { nameForField } from './field-name';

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
