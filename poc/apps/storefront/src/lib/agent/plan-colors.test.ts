import { DEFAULT_THEME, parseTheme, themeFromPrimary } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { applyPlanColors, themeColor } from './plan-colors';

describe('applyPlanColors', () => {
  it('sets the named groups and neutrals over the theme and leaves the rest', () => {
    const base = { ...themeFromPrimary('#111111'), colors: { ...DEFAULT_THEME.colors, sale: { source: '#e11d48' } } };
    const { theme, applied, warnings } = applyPlanColors(base, { primary: '#6f4e37', bg: '#fbf7f2', text: '#2b1d14' });
    expect(applied).toEqual(['primary', 'bg', 'text']);
    expect(warnings).toEqual([]);
    expect(theme.colors.primary!.source).toBe('#6f4e37');
    expect(theme.colors.sale).toEqual({ source: '#e11d48' });
    expect(theme.colors.secondary).toEqual(DEFAULT_THEME.colors.secondary);
    expect(theme.neutrals).toEqual({ bg: '#fbf7f2', surface: DEFAULT_THEME.neutrals.surface, text: '#2b1d14' });
    expect(parseTheme(theme).ok).toBe(true);
  });

  it('does not change the theme it is given', () => {
    const base = themeFromPrimary('#111111');
    applyPlanColors(base, { primary: '#222222', bg: '#000000' });
    expect(base).toEqual(themeFromPrimary('#111111'));
  });

  it('keeps the layer of a group and only changes its source colour', () => {
    const base = { ...DEFAULT_THEME, colors: { ...DEFAULT_THEME.colors, primary: { source: '#111111', label: 'Brand', lightness: { soft: 70 } } } };
    expect(applyPlanColors(base, { primary: '#222222' }).theme.colors.primary).toEqual({ source: '#222222', label: 'Brand', lightness: { soft: 70 } });
  });

  it('expands a three-digit colour and accepts capitals', () => {
    const { theme } = applyPlanColors(DEFAULT_THEME, { primary: '#0AF', accent: '#00FF00' });
    expect(theme.colors.primary!.source).toBe('#00aaff');
    expect(theme.colors.accent!.source).toBe('#00ff00');
  });

  it('ignores a value that is not #rrggbb or a name the theme does not know, each with a warning', () => {
    const { theme, applied, warnings } = applyPlanColors(DEFAULT_THEME, {
      primary: '#112233',
      accent: 'url(//evil)',
      secondary: 'red;x',
      text: 'rgb(1, 2, 3)',
      muted: '#123456',
    });
    expect(applied).toEqual(['primary']);
    expect(warnings).toEqual([
      'Colour accent ignored: use #rrggbb',
      'Colour secondary ignored: use #rrggbb',
      'Colour text ignored: use #rrggbb',
      'Colour muted ignored: the theme has no colour with this name',
    ]);
    expect(theme.colors.accent).toEqual(DEFAULT_THEME.colors.accent);
    expect(theme.neutrals.text).toBe(DEFAULT_THEME.neutrals.text);
  });

  it('reads the colour the contrast check needs', () => {
    const theme = applyPlanColors(DEFAULT_THEME, { primary: '#112233', bg: '#000000' }).theme;
    expect(themeColor(theme, 'primary')).toBe('#112233');
    expect(themeColor(theme, 'bg')).toBe('#000000');
    expect(themeColor(theme, 'text')).toBe(DEFAULT_THEME.neutrals.text);
    expect(themeColor(theme, 'secondary')).toBe(DEFAULT_THEME.colors.secondary!.source);
  });
});
