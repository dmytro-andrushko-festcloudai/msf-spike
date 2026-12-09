const NAME = /^[a-z0-9][a-z0-9-]*$/;
const HEX = /^#[0-9a-f]{3,8}$/i;
const FN_COLOR = /^(rgb|hsl)a?\(\s*[0-9.%\s,/-]+\)$/i;
const LENGTH = /^-?[0-9]*\.?[0-9]+(px|rem|em|%)?$/;
const FONTS = /^[a-z0-9 ,'"-]+$/i;

export const MAX_THEME_KEYS = 20;

/** The one definition of a value that is safe to put into a CSS custom property. */
export function isSafeThemeValue(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 200) return false;
  return HEX.test(v) || FN_COLOR.test(v) || LENGTH.test(v) || FONTS.test(v);
}

/** Why a `Store.theme` entry (unprefixed name, e.g. `primary`) is not acceptable, or null. */
/** The blocks' colours when a theme sets none; `packages/blocks/src/tokens.css` must declare the same (pinned by a test). */
export const DEFAULT_THEME_COLORS = { primary: '#0b5fff', secondary: '#ce8509', text: '#1a1a1a', bg: '#ffffff' } as const;

export function themeEntryError(key: string, value: unknown): string | null {
  if (!NAME.test(key)) return 'invalid name';
  if (typeof value !== 'string' || !isSafeThemeValue(value)) return 'unsafe value';
  return null;
}
