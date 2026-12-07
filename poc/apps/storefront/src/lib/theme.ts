const KEY = /^--[a-z0-9-]+$/;
const HEX = /^#[0-9a-f]{3,8}$/i;
const FN_COLOR = /^(rgb|hsl)a?\(\s*[0-9.%\s,/-]+\)$/i;
const LENGTH = /^-?[0-9]*\.?[0-9]+(px|rem|em|%)?$/;
const FONTS = /^[a-z0-9 ,'"-]+$/i;

function isSafeValue(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 200) return false;
  return HEX.test(v) || FN_COLOR.test(v) || LENGTH.test(v) || FONTS.test(v);
}

export function sanitizeTheme(theme: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme)) {
    if (KEY.test(key) && typeof value === 'string' && isSafeValue(value)) out[key] = value.trim();
  }
  return out;
}

export function themeStyle(theme: Record<string, string>): Record<string, string> {
  const prefixed: Record<string, string> = {};
  for (const [k, v] of Object.entries(theme)) prefixed[`--color-${k}`] = v;
  return sanitizeTheme(prefixed);
}
