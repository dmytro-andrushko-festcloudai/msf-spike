import { isSafeThemeValue } from '@poc/data';

const KEY = /^--[a-z0-9-]+$/;
export function sanitizeTheme(theme: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme)) {
    if (KEY.test(key) && typeof value === 'string' && isSafeThemeValue(value)) out[key] = value.trim();
  }
  return out;
}

export function themeStyle(theme: Record<string, string>): Record<string, string> {
  const prefixed: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme)) prefixed[`--color-${k}`] = v;
  return sanitizeTheme(prefixed);
}
