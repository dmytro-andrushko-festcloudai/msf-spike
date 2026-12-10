import type { CSSProperties } from 'react';
import { DEFAULT_THEME_COLORS, isSafeThemeValue } from '@msf/data/theme-rules';
import { BREAKPOINTS } from '@msf/block-schema';
import { parseColor, pickOnColor } from './color';

const KEY = /^--[a-z0-9-]+$/;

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
    '--color-on-primary': pickOnColor(effective(safe['--color-primary'], DEFAULT_THEME_COLORS.primary)),
    '--color-on-secondary': pickOnColor(effective(safe['--color-secondary'], DEFAULT_THEME_COLORS.secondary)),
  };
}

const PAGE_LAYOUT = {
  display: 'flex',
  flexDirection: 'column',
  minHeight: '100vh',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
  containerType: 'inline-size',
  containerName: BREAKPOINTS.container,
} as const;

/** The one wrapper (class and inline style) a page is rendered in: live site, preview and the editor canvas. */
export function themedPage(theme: Record<string, string>): { className: string; style: CSSProperties } {
  return { className: 'theme-root', style: { ...themeStyle(theme), ...PAGE_LAYOUT } as CSSProperties };
}
