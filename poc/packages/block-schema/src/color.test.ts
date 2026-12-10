import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor, pickOnColor } from './color';

describe('parseColor', () => {
  it.each([
    ['#fff', { r: 255, g: 255, b: 255, a: 1 }],
    ['#0b5fff', { r: 11, g: 95, b: 255, a: 1 }],
    ['#F00', { r: 255, g: 0, b: 0, a: 1 }],
    ['#f008', { r: 255, g: 0, b: 0, a: 0x88 / 255 }],
    ['#ff000080', { r: 255, g: 0, b: 0, a: 0x80 / 255 }],
    ['rgb(1, 2, 3)', { r: 1, g: 2, b: 3, a: 1 }],
    ['rgba(1,2,3,0.5)', { r: 1, g: 2, b: 3, a: 0.5 }],
    ['rgb(1 2 3 / 50%)', { r: 1, g: 2, b: 3, a: 0.5 }],
    ['rgb(100%, 0%, 0%)', { r: 255, g: 0, b: 0, a: 1 }],
    ['hsl(0, 100%, 50%)', { r: 255, g: 0, b: 0, a: 1 }],
    ['hsla(120, 100%, 25%, 0.5)', { r: 0, g: 127.5, b: 0, a: 0.5 }],
    ['  #fff  ', { r: 255, g: 255, b: 255, a: 1 }],
  ])('parses %s', (input, expected) => {
    const c = parseColor(input)!;
    expect(c).not.toBeNull();
    expect(c.r).toBeCloseTo(expected.r, 0);
    expect(c.g).toBeCloseTo(expected.g, 0);
    expect(c.b).toBeCloseTo(expected.b, 0);
    expect(c.a).toBeCloseTo(expected.a, 5);
  });

  it.each([
    '',
    'red',
    '#ff',
    '#fffff',
    '#ggg',
    'rgb(1,2)',
    'rgb(a,b,c)',
    'rgb(1,2,3,4,5)',
    'url(//evil)',
    'var(--x)',
    '#fff;position:fixed',
    'rgb(1,2,3);x:y',
    '8px',
  ])('rejects %j', (input) => {
    expect(parseColor(input)).toBeNull();
  });

  it('rejects non-strings', () => {
    expect(parseColor(undefined as unknown as string)).toBeNull();
  });
});

describe('contrastRatio', () => {
  const black = { r: 0, g: 0, b: 0, a: 1 };
  const white = { r: 255, g: 255, b: 255, a: 1 };
  it('is 21 for black on white in either order and 1 for equal colours', () => {
    expect(contrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, black)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBeCloseTo(1, 5);
  });
  // WCAG: (L1 + 0.05) / (L2 + 0.05) with L(#0b5fff) = 0.1547 gives 5.13; the brief's 5.9 is not what the formula yields.
  it('matches known values', () => {
    expect(contrastRatio(parseColor('#ffffff')!, parseColor('#0b5fff')!)).toBeCloseTo(5.13, 1);
    expect(contrastRatio(parseColor('#d97706')!, parseColor('#fbf7f2')!)).toBeCloseTo(2.99, 1);
  });
  it('composites alpha over white', () => {
    expect(contrastRatio({ r: 0, g: 0, b: 0, a: 0 }, white)).toBeCloseTo(1, 5);
  });
});

describe('pickOnColor', () => {
  it('picks white on dark and near-black on light', () => {
    expect(pickOnColor('#0b5fff')).toBe('#ffffff');
    expect(pickOnColor('#000000')).toBe('#ffffff');
    expect(pickOnColor('#ffffff')).toBe('#111111');
    expect(pickOnColor('#f59e0b')).toBe('#111111');
  });
  it('treats a transparent background as white', () => {
    expect(pickOnColor('rgba(0,0,0,0)')).toBe('#111111');
  });
});
