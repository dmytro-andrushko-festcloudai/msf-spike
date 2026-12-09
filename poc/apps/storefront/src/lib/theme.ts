import { isSafeThemeValue } from '@poc/data';
import { parseColor, pickOnColor } from './color';

const KEY = /^--[a-z0-9-]+$/;
const DEFAULT_PRIMARY = '#0b5fff';
const DEFAULT_SECONDARY = '#f59e0b';

export function sanitizeTheme(theme: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme)) {
    if (KEY.test(key) && typeof value === 'string' && isSafeThemeValue(value)) out[key] = value.trim();
  }
  return out;
}

const effective = (value: string | undefined, fallback: string) =>
  value !== undefined && parseColor(value) ? value : fallback;

export function themeStyle(theme: Record<string, string>): Record<string, string> {
  const prefixed: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme)) prefixed[`--color-${k}`] = v;
  const safe = sanitizeTheme(prefixed);
  return {
    ...safe,
    '--color-on-primary': pickOnColor(effective(safe['--color-primary'], DEFAULT_PRIMARY)),
    '--color-on-secondary': pickOnColor(effective(safe['--color-secondary'], DEFAULT_SECONDARY)),
  };
}
