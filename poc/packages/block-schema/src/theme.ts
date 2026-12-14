import { pickOnColor } from './color';
import { BREAKPOINTS } from './custom-css';
import { generateShades, SHADE_STEPS } from './shades';
import { FONT_STACKS, themeOrDefault, type SiteTheme } from './theme-rules';

/** The CSS variables of a theme. Whatever does not parse is replaced by the default theme, so a stored value never reaches a style unchecked. */
export function themeStyle(theme: SiteTheme): Record<string, string> {
  const safe = themeOrDefault(theme);
  const out: Record<string, string> = {};
  for (const [name, group] of Object.entries(safe.colors)) {
    const shades = generateShades(group.source, group.lightness)!;
    for (const step of SHADE_STEPS) out[`--color-${name}-${step}`] = shades[step];
    out[`--color-on-${name}`] = pickOnColor(shades.default);
  }
  out['--color-bg'] = safe.neutrals.bg;
  out['--color-surface'] = safe.neutrals.surface;
  out['--color-text'] = safe.neutrals.text;
  out['--font-heading'] = FONT_STACKS[safe.fonts.heading];
  out['--font-body'] = FONT_STACKS[safe.fonts.body];
  return out;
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
export function themedPage(theme: SiteTheme): { className: string; style: Record<string, string> } {
  return { className: 'theme-root', style: { ...themeStyle(theme), ...PAGE_LAYOUT } };
}
