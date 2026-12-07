import { describe, expect, it } from 'vitest';
import { sanitizeTheme, themeStyle } from './theme';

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
    expect(themeStyle({ primary: '#123456', 'a;b': '#fff', bad: 'red;x:y' })).toEqual({ '--color-primary': '#123456' });
  });
});
