export const SHADE_STEPS = [
  'light-soft',
  'light-hover',
  'light-focus',
  'light-default',
  'light-muted',
  'soft',
  'hover',
  'default',
  'focus',
  'muted',
  'extra',
] as const;

export type ShadeStep = (typeof SHADE_STEPS)[number];

export const LIGHTNESS_SCALE: Record<ShadeStep, number> = {
  'light-soft': 98,
  'light-hover': 96,
  'light-focus': 93,
  'light-default': 86,
  'light-muted': 77,
  soft: 68,
  hover: 58,
  default: 47,
  focus: 39,
  muted: 31,
  extra: 22,
};

type Rgb = { r: number; g: number; b: number };
type Hsl = { h: number; s: number; l: number };

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function hexToRgb(hex: string): Rgb | undefined {
  const match = HEX.exec(hex);
  if (!match) return undefined;
  const digits = match[1]!.length === 3 ? [...match[1]!].map((d) => d + d).join('') : match[1]!;
  const n = parseInt(digits, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const rgbToHex = ({ r, g, b }: Rgb) =>
  `#${[r, g, b].map((c) => clamp(Math.round(c), 0, 255).toString(16).padStart(2, '0')).join('')}`;

function rgbToHsl({ r, g, b }: Rgb): Hsl {
  const [rn, gn, bn] = [r / 255, g / 255, b / 255];
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === rn ? ((gn - bn) / d) % 6 : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4;
  return { h: (h * 60 + 360) % 360, s: s * 100, l: l * 100 };
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sn * Math.min(ln, 1 - ln);
  const f = (n: number) => 255 * (ln - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
  return { r: f(0), g: f(8), b: f(4) };
}

/** Eleven shades of one colour: the source itself is `default`, the other steps change only the lightness. */
export function generateShades(
  source: string,
  lightness: Partial<Record<ShadeStep, number>> = {},
): Record<ShadeStep, string> | undefined {
  const rgb = typeof source === 'string' ? hexToRgb(source) : undefined;
  if (!rgb) return undefined;
  const base = rgbToHsl(rgb);
  const shades = {} as Record<ShadeStep, string>;
  for (const step of SHADE_STEPS) {
    shades[step] = step === 'default' ? rgbToHex(rgb) : rgbToHex(hslToRgb({ ...base, l: lightness[step] ?? LIGHTNESS_SCALE[step] }));
  }
  return shades;
}
