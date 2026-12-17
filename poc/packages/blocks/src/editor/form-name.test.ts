import { describe, expect, it } from 'vitest';
import type { PageNode } from '@msf/block-schema';
import { formNameOf, withFormName } from './form-name';

const node = (type: string, props: Record<string, unknown>) => ({ type, props }) as unknown as PageNode;
const section = (...children: PageNode[]) => ({ id: 's', as: 'section', children }) as Record<string, unknown>;

describe('the form name of a section', () => {
  it('is the name of the first form inside it, however deep', () => {
    const props = section(node('Text', { id: 't' }), node('Stack', { id: 'x', children: [node('Form', { id: 'f', displayName: 'Contact form', children: [] })] }));
    expect(formNameOf(props)).toBe('Contact form');
  });

  it('is empty when there is no form', () => {
    expect(formNameOf(section(node('Text', { id: 't' })))).toBeUndefined();
  });

  it('writes the same stored value the Form block itself edits, and nothing else', () => {
    const props = section(node('Form', { id: 'f', displayName: 'Contact form', direction: 'column', children: [] }));
    const next = withFormName(props, 'Sales');
    expect(formNameOf(next)).toBe('Sales');
    expect((next.children as PageNode[])[0]!.props).toMatchObject({ id: 'f', direction: 'column' });
    expect(formNameOf(props)).toBe('Contact form');
    expect(Object.keys(next)).toEqual(Object.keys(props));
  });
});
