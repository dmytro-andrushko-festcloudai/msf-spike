import { describe, expect, it } from 'vitest';
import { canvasPageStyle } from './puck-editor-shell';

const page = { className: 'theme-root', style: { containerType: 'inline-size', containerName: 'msf', minHeight: '100vh' } as const };

describe('canvasPageStyle', () => {
  it('keeps the page style (the msf container) and takes the viewport width', () => {
    expect(canvasPageStyle(page, 390)).toEqual({ ...page.style, width: 390, marginInline: 'auto' });
  });
  it('fills the canvas for a non-numeric viewport width', () => {
    expect(canvasPageStyle(page, '100%').width).toBe('100%');
    expect(canvasPageStyle(page, undefined).width).toBe('100%');
  });
});
