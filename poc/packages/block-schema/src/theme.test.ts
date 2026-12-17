import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHADE_STEPS, generateShades } from './shades';
import { DEFAULT_THEME, MAX_THEME_GROUPS, THEME_FONTS, parseTheme, themeFromPrimary, themeOrDefault, type SiteTheme } from './theme-rules';
import { themeStyle, themedPage } from './theme';
import { contrastRatio, parseColor, pickOnColor } from './color';

const withColors = (colors: SiteTheme['colors']): SiteTheme => ({ ...DEFAULT_THEME, colors });
const group = (source: string) => ({ source });

describe('parseTheme', () => {
  it('accepts the default theme and returns it unchanged', () => {
    const result = parseTheme(DEFAULT_THEME);
    expect(result).toEqual({ ok: true, theme: DEFAULT_THEME });
  });

  it('accepts a custom group, a label and a lightness override', () => {
    const theme = withColors({
      ...DEFAULT_THEME.colors,
      sale: { source: '#E11D48', label: 'Sale', lightness: { 'light-soft': 95 } },
    });
    const result = parseTheme(theme);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.theme.colors.sale!.source).toBe('#e11d48');
  });

  it.each([
    ['a source that is not #rrggbb', withColors({ ...DEFAULT_THEME.colors, primary: group('red') }), 'colors.primary.source', 'Colour must be #rrggbb'],
    ['a source with a declaration', withColors({ ...DEFAULT_THEME.colors, primary: group('#0b5fff;x:y') }), 'colors.primary.source', 'Colour must be #rrggbb'],
    ['a capitalised group name', withColors({ ...DEFAULT_THEME.colors, Sale: group('#e11d48') }), 'colors.Sale', 'Group name'],
    ['a group name with an underscore', withColors({ ...DEFAULT_THEME.colors, sale_2: group('#e11d48') }), 'colors.sale_2', 'Group name'],
    ['a group name with a space', withColors({ ...DEFAULT_THEME.colors, 'sale 2': group('#e11d48') }), 'colors.sale 2', 'Group name'],
    ['a lightness above 100', withColors({ ...DEFAULT_THEME.colors, primary: { source: '#0b5fff', lightness: { soft: 120 } } }), 'colors.primary.lightness.soft', ''],
    ['an unknown step in lightness', withColors({ ...DEFAULT_THEME.colors, primary: { source: '#0b5fff', lightness: { dark: 20 } as never } }), 'colors.primary.lightness', ''],
    ['a label with a line break', withColors({ ...DEFAULT_THEME.colors, primary: { source: '#0b5fff', label: 'a\nb' } }), 'colors.primary.label', ''],
    ['a neutral that is not a colour', { ...DEFAULT_THEME, neutrals: { ...DEFAULT_THEME.neutrals, bg: 'url(x)' } }, 'neutrals.bg', 'Colour must be #rrggbb'],
    ['a font outside the list', { ...DEFAULT_THEME, fonts: { ...DEFAULT_THEME.fonts, body: 'Comic Sans' } }, 'fonts.body', 'Font must be one of'],
    ['an unknown top-level key', { ...DEFAULT_THEME, extra: 1 }, '', ''],
    ['a non-object', null, '', ''],
  ])('refuses %s', (_name, input, path, message) => {
    const result = parseTheme(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.length).toBeGreaterThan(0);
      if (path) expect(result.issues.map((i) => i.path)).toContain(path);
      if (message) expect(result.issues.some((i) => i.message.includes(message))).toBe(true);
    }
  });

  it('requires primary, secondary and accent', () => {
    for (const name of ['primary', 'secondary', 'accent']) {
      const { [name]: _removed, ...rest } = DEFAULT_THEME.colors;
      const result = parseTheme(withColors(rest));
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.issues.some((i) => i.message.includes(name))).toBe(true);
    }
  });

  it(`allows at most ${MAX_THEME_GROUPS} groups`, () => {
    const extra = Object.fromEntries(Array.from({ length: MAX_THEME_GROUPS - 3 }, (_, i) => [`g${i}`, group('#123456')]));
    expect(parseTheme(withColors({ ...DEFAULT_THEME.colors, ...extra })).ok).toBe(true);
    const result = parseTheme(withColors({ ...DEFAULT_THEME.colors, ...extra, one: group('#123456') }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues[0]!.message).toContain(String(MAX_THEME_GROUPS));
  });

  it('knows the allowed fonts', () => {
    expect(THEME_FONTS).toEqual(['system-ui', 'Inter', 'Georgia', 'Merriweather', 'Roboto', 'Open Sans']);
  });
});

describe('themeOrDefault', () => {
  it('reads an empty, null or old flat theme as the default', () => {
    expect(themeOrDefault({})).toEqual(DEFAULT_THEME);
    expect(themeOrDefault(null)).toEqual(DEFAULT_THEME);
    expect(themeOrDefault(undefined)).toEqual(DEFAULT_THEME);
    expect(themeOrDefault({ primary: '#ffffff' })).toEqual(DEFAULT_THEME);
  });
  it('returns a valid theme as is', () => {
    const theme = withColors({ ...DEFAULT_THEME.colors, primary: group('#111111') });
    expect(themeOrDefault(theme)).toEqual(theme);
  });
});

describe('themeStyle', () => {
  const style = themeStyle(DEFAULT_THEME);

  it('writes eleven steps per group, an on-colour per group, three neutrals and two fonts', () => {
    const expected = [
      ...['primary', 'secondary', 'accent'].flatMap((g) => [...SHADE_STEPS.map((s) => `--color-${g}-${s}`), `--color-on-${g}`]),
      '--color-bg',
      '--color-surface',
      '--color-text',
      '--font-heading',
      '--font-body',
    ];
    expect(Object.keys(style).sort()).toEqual(expected.sort());
  });

  it('takes the steps from the shade generator', () => {
    const shades = generateShades(DEFAULT_THEME.colors.primary!.source)!;
    for (const step of SHADE_STEPS) expect(style[`--color-primary-${step}`]).toBe(shades[step]);
  });

  it('picks a readable on-colour from the default step', () => {
    const dark = themeStyle(withColors({ ...DEFAULT_THEME.colors, primary: group('#000000') }));
    const light = themeStyle(withColors({ ...DEFAULT_THEME.colors, primary: group('#fde68a') }));
    expect(dark['--color-on-primary']).toBe('#ffffff');
    expect(light['--color-on-primary']).toBe('#111111');
  });

  it('applies the lightness override of a step', () => {
    const custom = themeStyle(withColors({ ...DEFAULT_THEME.colors, primary: { source: '#0b5fff', lightness: { 'light-soft': 90 } } }));
    expect(custom['--color-primary-light-soft']).not.toBe(style['--color-primary-light-soft']);
    expect(custom['--color-primary-soft']).toBe(style['--color-primary-soft']);
  });

  it('writes a custom group', () => {
    const custom = themeStyle(withColors({ ...DEFAULT_THEME.colors, sale: group('#e11d48') }));
    expect(custom['--color-sale-default']).toBe('#e11d48');
    expect(custom['--color-on-sale']).toBeDefined();
  });

  it('writes only values that are safe in a declaration', () => {
    for (const value of Object.values(style)) expect(value).not.toMatch(/[;{}<>\\]|url\(/i);
  });

  it('falls back to the default theme for data that does not parse', () => {
    expect(themeStyle({ primary: '#ffffff' } as never)).toEqual(style);
    expect(themeStyle(withColors({ ...DEFAULT_THEME.colors, primary: group('url(//evil)') }))).toEqual(style);
  });

  it('maps a font name to a stack with fallbacks', () => {
    const custom = themeStyle({ ...DEFAULT_THEME, fonts: { heading: 'Georgia', body: 'Inter' } });
    expect(custom['--font-heading']).toBe('Georgia, serif');
    expect(custom['--font-body']).toBe('Inter, system-ui, sans-serif');
  });
});

describe('themedPage', () => {
  it('returns the theme-root class, the variables and the page layout', () => {
    const { className, style } = themedPage(DEFAULT_THEME);
    expect(className).toBe('theme-root');
    expect(style['--color-primary-default']).toBe('#0b5fff');
    expect(style['--color-on-primary']).toBe('#ffffff');
    expect(style.background).toBe('var(--color-bg)');
    expect(style.color).toBe('var(--color-text)');
    expect(style.containerType).toBe('inline-size');
    expect(style.containerName).toBe('msf');
  });

  it('renders the default theme for an empty or broken one', () => {
    expect(themedPage({} as never)).toEqual(themedPage(DEFAULT_THEME));
  });
});

describe('themeFromPrimary', () => {
  it('is the default theme with another primary colour, and a fresh object each time', () => {
    const theme = themeFromPrimary('#7c3aed');
    expect(parseTheme(theme).ok).toBe(true);
    expect(theme.colors.primary!.source).toBe('#7c3aed');
    expect(theme.colors.secondary).toEqual(DEFAULT_THEME.colors.secondary);
    expect(theme.neutrals).toEqual(DEFAULT_THEME.neutrals);
    theme.colors.secondary!.source = '#000000';
    expect(DEFAULT_THEME.colors.secondary!.source).toBe('#ce8509');
    expect(themeFromPrimary('#7c3aed').colors.secondary!.source).toBe('#ce8509');
  });
});

describe('default neutrals', () => {
  it('are the neutral palette: light grey page, white surface, near-black text', () => {
    expect(DEFAULT_THEME.neutrals).toEqual({ bg: '#fafafa', surface: '#ffffff', text: '#18181b' });
  });

  const ratio = (a: string, b: string) => contrastRatio(parseColor(a)!, parseColor(b)!);
  const mix = (fg: string, bg: string, share: number) => {
    const f = parseColor(fg)!;
    const b = parseColor(bg)!;
    const c = (x: number, y: number) => Math.round(x * share + y * (1 - share)).toString(16).padStart(2, '0');
    return `#${c(f.r, b.r)}${c(f.g, b.g)}${c(f.b, b.b)}`;
  };

  it('keep text readable on the page and on the surface', () => {
    const { bg, surface, text } = DEFAULT_THEME.neutrals;
    expect(ratio(text, bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('keep the secondary text (75% text over the page, as in tokens.css) readable', () => {
    const { bg, surface, text } = DEFAULT_THEME.neutrals;
    expect(ratio(mix(text, bg, 0.75), bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(mix(text, bg, 0.75), surface)).toBeGreaterThanOrEqual(4.5);
  });

  it('still pick readable text on every default brand colour', () => {
    for (const group of Object.values(DEFAULT_THEME.colors)) {
      const on = pickOnColor(group.source);
      expect(ratio(on, group.source)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('write the secondary text and the border into tokens.css as 75% and 10% of the text colour', () => {
    const css = readFileSync(new URL('../../blocks/src/tokens.css', import.meta.url), 'utf8');
    expect(css).toContain('--color-muted: color-mix(in srgb, var(--color-text) 75%, var(--color-bg));');
    expect(css).toContain('--color-border: color-mix(in srgb, var(--color-text) 10%, var(--color-bg));');
  });
});
