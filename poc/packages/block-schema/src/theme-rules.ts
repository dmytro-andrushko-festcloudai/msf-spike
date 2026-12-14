import { z } from 'zod';
import { SHADE_STEPS } from './shades';

export const THEME_FONTS = ['system-ui', 'Inter', 'Georgia', 'Merriweather', 'Roboto', 'Open Sans'] as const;
export type ThemeFont = (typeof THEME_FONTS)[number];

/** Font names are stored; the stacks are what a page writes into `--font-*`. `system-ui` must equal `--font-body` in tokens.css. */
export const FONT_STACKS: Record<ThemeFont, string> = {
  'system-ui': "system-ui, -apple-system, 'Segoe UI', sans-serif",
  Inter: 'Inter, system-ui, sans-serif',
  Georgia: 'Georgia, serif',
  Merriweather: 'Merriweather, Georgia, serif',
  Roboto: 'Roboto, system-ui, sans-serif',
  'Open Sans': "'Open Sans', system-ui, sans-serif",
};

export const MAX_THEME_GROUPS = 8;
export const REQUIRED_THEME_GROUPS = ['primary', 'secondary', 'accent'] as const;
export const GROUP_NAME_PATTERN = '[a-z][a-z0-9-]{0,19}';
export const GROUP_NAME = new RegExp(`^${GROUP_NAME_PATTERN}$`);

export interface ThemeGroup {
  source: string;
  label?: string;
  lightness?: Partial<Record<(typeof SHADE_STEPS)[number], number>>;
}

export interface SiteTheme {
  colors: Record<string, ThemeGroup>;
  neutrals: { bg: string; surface: string; text: string };
  fonts: { heading: ThemeFont; body: ThemeFont };
}

export const DEFAULT_THEME: SiteTheme = {
  colors: {
    primary: { source: '#0b5fff' },
    secondary: { source: '#ce8509' },
    accent: { source: '#0f9d58' },
  },
  neutrals: { bg: '#ffffff', surface: '#f5f6f8', text: '#1a1a1a' },
  fonts: { heading: 'system-ui', body: 'system-ui' },
};

const Hex = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, { message: 'Colour must be #rrggbb' })
  .transform((v) => v.toLowerCase());

const GROUP_NAME_MESSAGE = 'Group name: a lowercase letter, then lowercase letters, digits or "-", up to 20 characters';

const Font = z.enum(THEME_FONTS, { message: `Font must be one of: ${THEME_FONTS.join(', ')}` });

const Group = z.strictObject({
  source: Hex,
  label: z
    .string()
    .max(40, { message: 'Label: up to 40 characters' })
    .regex(/^[^\u0000-\u001f\u007f-\u009f\u2028\u2029]*$/, { message: 'Label must not contain line breaks' })
    .optional(),
  lightness: z.partialRecord(z.enum(SHADE_STEPS), z.number().min(0).max(100)).optional(),
});

const ThemeSchema = z.strictObject({
  colors: z.record(z.string(), Group).superRefine((colors, ctx) => {
    const names = Object.keys(colors);
    for (const name of names) if (!GROUP_NAME.test(name)) ctx.addIssue({ code: 'custom', path: [name], message: GROUP_NAME_MESSAGE });
    if (names.length > MAX_THEME_GROUPS) ctx.addIssue({ code: 'custom', message: `At most ${MAX_THEME_GROUPS} colour groups` });
    for (const required of REQUIRED_THEME_GROUPS) {
      if (!names.includes(required)) ctx.addIssue({ code: 'custom', message: `The "${required}" colour group is required` });
    }
  }),
  neutrals: z.strictObject({ bg: Hex, surface: Hex, text: Hex }),
  fonts: z.strictObject({ heading: Font, body: Font }),
});

export interface ThemeIssue {
  path: string;
  message: string;
}

export type ThemeResult = { ok: true; theme: SiteTheme } | { ok: false; issues: ThemeIssue[] };

export function parseTheme(input: unknown): ThemeResult {
  const parsed = ThemeSchema.safeParse(input);
  if (parsed.success) return { ok: true, theme: parsed.data as SiteTheme };
  return { ok: false, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
}

/** Anything stored before the grouped format, or damaged, reads as the default theme. */
export function themeOrDefault(input: unknown): SiteTheme {
  const result = parseTheme(input);
  return result.ok ? result.theme : DEFAULT_THEME;
}

/** The default theme with another primary colour; each call returns a new object. */
export function themeFromPrimary(primary: string): SiteTheme {
  const theme = structuredClone(DEFAULT_THEME);
  theme.colors.primary = { source: primary };
  return theme;
}
