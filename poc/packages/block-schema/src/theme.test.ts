import { describe, expect, it } from 'vitest';
import { sanitizeTheme, themedPage, themeStyle } from './theme';

describe('sanitizeTheme', () => {
  it('passes a valid theme unchanged', () => {
    const t = {
      '--color-primary': '#0b5fff',
      '--color-bg': 'rgb(1, 2, 3)',
      '--radius': '0.5rem',
      '--space-1': '8px',
      '--font-body': "system-ui, 'Segoe UI', sans-serif",
    };
    expect(sanitizeTheme(t)).toEqual(t);
  });
  it('drops declaration injection in values', () => {
    expect(sanitizeTheme({ '--a': 'red;position:fixed' })).toEqual({});
  });
  it('drops url() and escapes and braces', () => {
    expect(sanitizeTheme({ '--a': 'url(//evil)', '--b': '\\75 rl(x)', '--c': 'a{b}', '--d': '<x>' })).toEqual({});
  });
  it('drops bad keys', () => {
    expect(sanitizeTheme({ color: '#fff', '--x;y': '#fff', '--X': '#fff' })).toEqual({});
  });
  it('themeStyle prefixes keys and filters', () => {
    expect(themeStyle({ primary: '#123456', 'a;b': '#fff', bad: 'red;x:y' })).toMatchObject({ '--color-primary': '#123456' });
    expect(themeStyle({ 'a;b': '#fff', bad: 'red;x:y' })).not.toHaveProperty('--color-bad');
  });
  it('passes unknown safe keys through', () => {
    expect(themeStyle({ accent: '#abc' })).toMatchObject({ '--color-accent': '#abc' });
  });
  it('emits on-colours for the effective primary and secondary', () => {
    expect(themeStyle({ primary: '#000000', secondary: '#ffffff' })).toMatchObject({
      '--color-on-primary': '#ffffff',
      '--color-on-secondary': '#111111',
    });
    expect(themeStyle({ primary: '#fde68a' })['--color-on-primary']).toBe('#111111');
  });
  it('emits on-colours for the defaults when the theme has no colours', () => {
    expect(themeStyle({})).toEqual({ '--color-on-primary': '#ffffff', '--color-on-secondary': '#111111' });
  });
  it('falls back to the default on-colour for an unparsable or unsafe colour', () => {
    expect(themeStyle({ primary: 'red', secondary: 'url(x)' })).toMatchObject({
      '--color-on-primary': '#ffffff',
      '--color-on-secondary': '#111111',
    });
  });
  it('still drops unsafe and over-long values', () => {
    const long = '#' + 'a'.repeat(300);
    const out = themeStyle({ a: 'url(//x)', b: 'red;x:y', c: 'a}b', d: 'var(--x)', e: long });
    expect(Object.keys(out).sort()).toEqual(['--color-on-primary', '--color-on-secondary']);
  });
});

describe('themedPage', () => {
  it('returns the theme-root class, the sanitized variables with on-colours and the page colours', () => {
    const { className, style: css } = themedPage({ primary: '#0b5fff', secondary: '#f59e0b', bg: 'url(x)' });
    const style = css as Record<string, string>;
    expect(className).toBe('theme-root');
    expect(style['--color-primary']).toBe('#0b5fff');
    expect(style['--color-on-primary']).toBe('#ffffff');
    expect(style['--color-on-secondary']).toBe('#111111');
    expect(style['--color-bg']).toBeUndefined();
    expect(style.background).toBe('var(--color-bg)');
    expect(style.color).toBe('var(--color-text)');
    expect(style.containerType).toBe('inline-size');
    expect(style.containerName).toBe('msf');
  });
});
