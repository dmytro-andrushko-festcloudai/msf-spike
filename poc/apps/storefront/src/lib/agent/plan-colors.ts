import type { SiteTheme } from '@msf/block-schema';

const GROUPS = ['primary', 'secondary', 'accent'] as const;
const NEUTRALS = ['bg', 'surface', 'text'] as const;
const isGroup = (key: string): key is (typeof GROUPS)[number] => (GROUPS as readonly string[]).includes(key);
const isNeutral = (key: string): key is (typeof NEUTRALS)[number] => (NEUTRALS as readonly string[]).includes(key);

function hex(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : undefined;
}

/** Puts the colours of a site plan over a theme: three groups by name and three neutrals; anything else is a warning, not an error. */
export function applyPlanColors(
  theme: SiteTheme,
  colors: Record<string, string>,
): { theme: SiteTheme; applied: string[]; warnings: string[] } {
  const next = structuredClone(theme);
  const applied: string[] = [];
  const warnings: string[] = [];
  for (const [key, value] of Object.entries(colors)) {
    if (!isGroup(key) && !isNeutral(key)) {
      warnings.push(`Colour ${key} ignored: the theme has no colour with this name`);
      continue;
    }
    const color = hex(value);
    if (!color) {
      warnings.push(`Colour ${key} ignored: use #rrggbb`);
      continue;
    }
    if (isGroup(key)) next.colors[key] = { ...next.colors[key], source: color };
    else next.neutrals[key] = color;
    applied.push(key);
  }
  return { theme: next, applied, warnings };
}

export function themeColor(theme: SiteTheme, key: 'primary' | 'secondary' | 'text' | 'bg'): string {
  return key === 'text' || key === 'bg' ? theme.neutrals[key] : theme.colors[key]!.source;
}
