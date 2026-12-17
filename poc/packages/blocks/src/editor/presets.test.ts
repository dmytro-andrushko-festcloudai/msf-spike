import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, generateShades } from '@msf/block-schema';
import { applyEdit } from './style-fields';
import { OFFERED_SPACE_LABELS, offeredPresets, presetKindOf, presetMatching, presetsFor } from './presets';

const labels = (key: string, theme?: unknown) => presetsFor(key, theme).map((p) => p.label);

describe('presetKindOf', () => {
  it('knows the colour, spacing and radius fields, and nothing else', () => {
    for (const key of ['color', 'bgColor', 'borderColor', 'overlay', 'lineColor', 'iconColor']) expect(presetKindOf(key), key).toBe('color');
    for (const key of ['padding', 'margin', 'gap']) expect(presetKindOf(key), key).toBe('space');
    expect(presetKindOf('borderRadius')).toBe('radius');
    for (const key of ['width', 'text', 'customCss', 'thickness']) expect(presetKindOf(key), key).toBeUndefined();
  });
});

describe('presetsFor', () => {
  it('offers None, S, M and L for spacing, in size order', () => {
    expect(offeredPresets(presetsFor('padding')).map((p) => [p.label, p.value])).toEqual([
      ['None', '0'],
      ['S', 'var(--space-2)'],
      ['M', 'var(--space-3)'],
      ['L', 'var(--space-4)'],
    ]);
    expect(OFFERED_SPACE_LABELS).toEqual(['S', 'M', 'L']);
  });

  it('still knows the retired steps so stored values read back', () => {
    expect(presetsFor('padding').map((p) => p.label)).toEqual(['None', 'XS', 'S', 'M', 'L', 'XL', 'XXL']);
    expect(labels('gap')).toEqual(labels('margin'));
  });

  it('offers the four corner sizes and None', () => {
    expect(presetsFor('borderRadius').map((p) => [p.label, p.value])).toEqual([
      ['None', '0'],
      ['Small', 'var(--radius-sm)'],
      ['Medium', 'var(--radius-md)'],
      ['Large', 'var(--radius-lg)'],
      ['Full', 'var(--radius-full)'],
    ]);
  });

  it('offers the colours of the site theme, then its neutral colours, with the real colour as the swatch', () => {
    const colors = presetsFor('bgColor');
    expect(colors.map((p) => p.label)).toEqual([
      'Primary (very light)', 'Primary (light)', 'Primary', 'Primary (dark)',
      'Secondary (very light)', 'Secondary (light)', 'Secondary', 'Secondary (dark)',
      'Accent (very light)', 'Accent (light)', 'Accent', 'Accent (dark)',
      'Background', 'Surface', 'Text',
    ]);
    const primary = generateShades(DEFAULT_THEME.colors.primary!.source)!;
    expect(colors.find((p) => p.label === 'Primary')).toEqual({ label: 'Primary', value: 'var(--color-primary-default)', swatch: primary.default });
    expect(colors.find((p) => p.label === 'Primary (dark)')!.value).toBe('var(--color-primary-extra)');
    expect(colors.find((p) => p.label === 'Surface')).toEqual({ label: 'Surface', value: 'var(--color-surface)', swatch: DEFAULT_THEME.neutrals.surface });
  });

  it('follows the theme of the site: its own groups and names', () => {
    const theme = { ...DEFAULT_THEME, colors: { ...DEFAULT_THEME.colors, brand: { source: '#aa3366', label: 'Berry' } } };
    expect(labels('color', theme)).toContain('Berry');
    expect(presetsFor('color', theme).find((p) => p.label === 'Berry')!.value).toBe('var(--color-brand-default)');
  });

  it('falls back to the default theme when the theme cannot be read', () => {
    expect(labels('bgColor', { colors: 'nope' })).toEqual(labels('bgColor'));
    expect(labels('bgColor', null)).toEqual(labels('bgColor'));
  });

  it('has no presets for other fields', () => {
    expect(presetsFor('width')).toEqual([]);
  });

  it('writes only values the page accepts, for every field that has presets', () => {
    for (const key of ['padding', 'margin', 'gap', 'borderRadius', 'bgColor', 'borderColor', 'overlay']) {
      for (const preset of presetsFor(key)) expect(applyEdit('Stack', {}, 'desktop', key, preset.value).error, `${key} ${preset.label}`).toBeUndefined();
    }
    const theme = { ...DEFAULT_THEME, colors: { ...DEFAULT_THEME.colors, brand: { source: '#aa3366' } } };
    for (const preset of presetsFor('bgColor', theme)) expect(applyEdit('Stack', {}, 'desktop', 'bgColor', preset.value).error, preset.label).toBeUndefined();
  });

  it('shows no technical words', () => {
    for (const key of ['padding', 'borderRadius', 'bgColor']) for (const p of presetsFor(key)) expect(p.label, p.label).not.toMatch(/var\(|--|px|css/i);
  });
});

describe('presetMatching', () => {
  it('finds the preset a stored value stands for', () => {
    expect(presetMatching(presetsFor('padding'), 'var(--space-3)')?.label).toBe('M');
    expect(presetMatching(presetsFor('padding'), '0')?.label).toBe('None');
    expect(presetMatching(presetsFor('bgColor'), 'var(--color-primary-default)')?.label).toBe('Primary');
  });

  it('treats a size equal to a step as that step, so the default 16px reads as M', () => {
    expect(presetMatching(presetsFor('gap'), '16px')?.label).toBe('M');
    expect(presetMatching(presetsFor('gap'), '40px')?.label).toBe('XL');
    expect(presetMatching(presetsFor('borderRadius'), '8px')?.label).toBe('Medium');
  });

  it('finds nothing for a custom value', () => {
    expect(presetMatching(presetsFor('padding'), '12px 24px')).toBeUndefined();
    expect(presetMatching(presetsFor('gap'), '13px')).toBeUndefined();
    expect(presetMatching(presetsFor('bgColor'), '#ff0000')).toBeUndefined();
    expect(presetMatching(presetsFor('bgColor'), undefined)).toBeUndefined();
    expect(presetMatching(presetsFor('padding'), 12)).toBeUndefined();
  });
});
