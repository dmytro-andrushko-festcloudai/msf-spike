import { generateShades, themeOrDefault, type ShadeStep } from '@msf/block-schema';

export type PresetKind = 'color' | 'space' | 'radius';

export interface Preset {
  label: string;
  value: string;
  swatch?: string;
  /** Still read from stored pages but no longer offered; the editor shows it only while it is the stored value. */
  retired?: boolean;
}

const COLOR_KEYS: ReadonlySet<string> = new Set(['color', 'bgColor', 'borderColor', 'overlay', 'lineColor', 'iconColor', 'fadeColor']);
const SPACE_KEYS: ReadonlySet<string> = new Set(['padding', 'margin', 'gap']);

export function presetKindOf(key: string): PresetKind | undefined {
  if (COLOR_KEYS.has(key)) return 'color';
  if (SPACE_KEYS.has(key)) return 'space';
  return key === 'borderRadius' ? 'radius' : undefined;
}

// The pixel sizes of the fixed tokens in tokens.css.
const SPACE_STEPS = [
  ['XS', 4],
  ['S', 8],
  ['M', 16],
  ['L', 24],
  ['XL', 40],
  ['XXL', 64],
] as const;
const RADIUS_STEPS = [
  ['Small', 'sm', 4],
  ['Medium', 'md', 8],
  ['Large', 'lg', 16],
  ['Full', 'full', 9999],
] as const;
const SHADES: readonly (readonly [ShadeStep, string])[] = [
  ['light-soft', ' (very light)'],
  ['soft', ' (light)'],
  ['default', ''],
  ['extra', ' (dark)'],
];

const NONE: Preset = { label: 'None', value: '0' };
const titleCase = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** The spacing steps the panel offers; the other steps stay in the schema for pages that already hold them. */
export const OFFERED_SPACE_LABELS: readonly string[] = ['S', 'M', 'L'];

const spacePresets = (): Preset[] => [
  NONE,
  ...SPACE_STEPS.map(([label], i): Preset => ({ label, value: `var(--space-${i + 1})`, ...(OFFERED_SPACE_LABELS.includes(label) ? {} : { retired: true }) })),
];

/** The choices to show: the offered ones, plus a retired one only while it is the stored value. */
export function offeredPresets(presets: Preset[], value?: unknown): Preset[] {
  const current = presetMatching(presets, value);
  return presets.filter((p) => !p.retired || p === current);
}
const radiusPresets = (): Preset[] => [NONE, ...RADIUS_STEPS.map(([label, token]) => ({ label, value: `var(--radius-${token})` }))];

function colorPresets(theme: unknown): Preset[] {
  const safe = themeOrDefault(theme);
  const groups = Object.entries(safe.colors).flatMap(([name, group]) => {
    const shades = generateShades(group.source, group.lightness);
    const title = group.label || titleCase(name);
    return shades ? SHADES.map(([step, suffix]) => ({ label: `${title}${suffix}`, value: `var(--color-${name}-${step})`, swatch: shades[step] })) : [];
  });
  return [
    ...groups,
    { label: 'Background', value: 'var(--color-bg)', swatch: safe.neutrals.bg },
    { label: 'Surface', value: 'var(--color-surface)', swatch: safe.neutrals.surface },
    { label: 'Text', value: 'var(--color-text)', swatch: safe.neutrals.text },
  ];
}

/** The ready choices of a field, first the ones the site's theme defines; `[]` for a field that has none. */
export function presetsFor(key: string, theme?: unknown): Preset[] {
  const kind = presetKindOf(key);
  return kind === 'color' ? colorPresets(theme) : kind === 'space' ? spacePresets() : kind === 'radius' ? radiusPresets() : [];
}

const SIZES: Record<string, number> = {
  '0': 0,
  ...Object.fromEntries(SPACE_STEPS.map(([, px], i) => [`var(--space-${i + 1})`, px])),
  ...Object.fromEntries(RADIUS_STEPS.map(([, token, px]) => [`var(--radius-${token})`, px])),
};

const sizeOf = (value: string): number | undefined => (value in SIZES ? SIZES[value] : /^\d+px$/.test(value) ? Number.parseInt(value, 10) : undefined);

/** The preset a stored value stands for; a size equal to a step counts as that step, so the default `16px` reads as M. */
export function presetMatching(presets: Preset[], value: unknown): Preset | undefined {
  if (typeof value !== 'string') return undefined;
  const exact = presets.find((p) => p.value === value);
  if (exact) return exact;
  const size = sizeOf(value);
  return size === undefined || presets.some((p) => p.swatch) ? undefined : presets.find((p) => sizeOf(p.value) === size);
}
