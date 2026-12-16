import { describe, expect, it } from 'vitest';
import { segmentsFor } from './segments';

const options = (...values: string[]) => values.map((value) => ({ label: value[0]!.toUpperCase() + value.slice(1), value }));

describe('segmentsFor', () => {
  it('turns a few short text choices of a known field into segments with the same values', () => {
    expect(segmentsFor('direction', [{ label: 'Side by side', value: 'row' }, { label: 'One under another', value: 'column' }], false)).toEqual([
      { value: 'row', label: 'Side by side' },
      { value: 'column', label: 'One under another' },
    ]);
  });

  it('adds a first segment for "not set" when the field can be left unset', () => {
    expect(segmentsFor('align', options('start', 'center', 'end'), true)).toEqual([
      { value: '', label: 'Default' },
      { value: 'start', label: 'Start' },
      { value: 'center', label: 'Center' },
      { value: 'end', label: 'End' },
    ]);
  });

  it('leaves a field that is not on the list of segmented ones to the list', () => {
    expect(segmentsFor('layout', options('grid', 'carousel'), false)).toBeUndefined();
  });

  it('leaves more than four segments, or long words, to the list', () => {
    expect(segmentsFor('variant', options('h1', 'h2', 'h3', 'body', 'small'), false)).toBeUndefined();
    expect(segmentsFor('align', options('start', 'center', 'end', 'stretch'), true)).toBeUndefined();
    expect(segmentsFor('direction', [{ label: 'One under another one', value: 'column' }, { label: 'Row', value: 'row' }], false)).toBeUndefined();
  });

  it('never offers a field whose values are not all text, nor a single choice', () => {
    expect(segmentsFor('size', [{ label: 'One', value: 1 }, { label: 'Two', value: 2 }], false)).toBeUndefined();
    expect(segmentsFor('size', [{ label: 'Yes', value: true }, { label: 'No', value: false }], false)).toBeUndefined();
    expect(segmentsFor('size', options('sm'), false)).toBeUndefined();
  });
});
