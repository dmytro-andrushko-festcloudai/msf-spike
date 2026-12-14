import { describe, expect, it } from 'vitest';
import { parseColor } from './color';
import { LIGHTNESS_SCALE, SHADE_STEPS, generateShades } from './shades';

function lightnessOf(hex: string): number {
  const c = parseColor(hex)!;
  const max = Math.max(c.r, c.g, c.b) / 255;
  const min = Math.min(c.r, c.g, c.b) / 255;
  return ((max + min) / 2) * 100;
}

describe('generateShades', () => {
  it('returns the eleven steps in order, with the source as the default step', () => {
    const shades = generateShades('#0b5fff')!;
    expect(Object.keys(shades)).toEqual([...SHADE_STEPS]);
    expect(shades.default).toBe('#0b5fff');
    for (const value of Object.values(shades)) expect(value).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('gets darker from light-soft to extra', () => {
    const shades = generateShades('#0b5fff')!;
    const values = SHADE_STEPS.map((step) => lightnessOf(shades[step]));
    for (let i = 1; i < values.length; i++) expect(values[i]!).toBeLessThan(values[i - 1]!);
  });

  it('uses the documented lightness scale', () => {
    expect(LIGHTNESS_SCALE).toEqual({
      'light-soft': 98,
      'light-hover': 96,
      'light-focus': 93,
      'light-default': 86,
      'light-muted': 77,
      soft: 68,
      hover: 58,
      default: 47,
      focus: 39,
      muted: 31,
      extra: 22,
    });
  });

  it('changes only the overridden step', () => {
    const base = generateShades('#ce8509')!;
    const custom = generateShades('#ce8509', { 'light-soft': 90 })!;
    expect(custom['light-soft']).not.toBe(base['light-soft']);
    expect(lightnessOf(custom['light-soft'])).toBeCloseTo(90, 0);
    for (const step of SHADE_STEPS) if (step !== 'light-soft') expect(custom[step]).toBe(base[step]);
  });

  it('accepts a three-digit hex and any letter case', () => {
    expect(generateShades('#0AF')!.default).toBe('#00aaff');
    expect(generateShades('#0B5FFF')!.default).toBe('#0b5fff');
  });

  it('refuses anything that is not a hex colour', () => {
    for (const bad of ['red', '#12', '', 'url(x)', 'rgb(1,2,3)', '#12345678', 'var(--x)', '#0b5fff;x']) {
      expect(generateShades(bad)).toBeUndefined();
    }
  });

  it('is deterministic', () => {
    expect(generateShades('#0b5fff')).toEqual(generateShades('#0b5fff'));
  });
});
