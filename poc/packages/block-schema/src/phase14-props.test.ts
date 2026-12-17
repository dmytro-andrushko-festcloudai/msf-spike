import { describe, expect, it } from 'vitest';
import { blockDefinitions, type BlockType } from './blocks';

const SHARED = ['adaptive', 'bgColor', 'borderColor', 'borderRadius', 'customCss', 'displayName', 'height', 'heightMode', 'hidden', 'margin', 'maxHeight', 'maxWidth', 'minHeight', 'minWidth', 'padding', 'width', 'widthMode'];

const OWN: Partial<Record<BlockType, string[]>> = {
  Modal: ['children', 'closeOnBackdrop', 'label', 'openAtStart', 'size'],
  Accordion: ['allowMultiple', 'items', 'openItem'],
  Input: ['label', 'max', 'min', 'multiline', 'name', 'placeholder', 'required', 'rows', 'step', 'stepper', 'type'],
  Select: ['label', 'name', 'options', 'placeholder', 'required'],
  Checkbox: ['defaultChecked', 'href', 'label', 'linkLabel', 'name', 'newTab', 'required'],
  Switcher: ['appearance', 'defaultValue', 'direction', 'label', 'name', 'options', 'required'],
  Carousel: ['arrows', 'children', 'dots', 'gap', 'slidesPerView'],
};

describe('props of the blocks that moved to Base UI (phase 14)', () => {
  it.each(Object.entries(OWN))('%s has the same own props as before the move: a widget adds no field to the schema', (type, own) => {
    const keys = Object.keys((blockDefinitions[type as BlockType].schema as unknown as { shape: object }).shape);
    expect(keys.filter((key) => !SHARED.includes(key)).sort()).toEqual(own);
  });
});
