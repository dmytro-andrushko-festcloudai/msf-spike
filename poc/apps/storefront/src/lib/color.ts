export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FN = /^(rgb|hsl)a?\(([0-9.%\s,/-]+)\)$/i;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function hex(value: string): Rgba | null {
  const m = HEX.exec(value);
  if (!m) return null;
  const h = m[1]!.length <= 4 ? [...m[1]!].map((c) => c + c).join('') : m[1]!;
  const byte = (i: number) => parseInt(h.slice(i, i + 2), 16);
  return { r: byte(0), g: byte(2), b: byte(4), a: h.length === 8 ? byte(6) / 255 : 1 };
}

function component(token: string, scale: number): number | null {
  const pct = token.endsWith('%');
  const n = Number(pct ? token.slice(0, -1) : token);
  if (!token || !Number.isFinite(n)) return null;
  return pct ? (n / 100) * scale : n;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

function fn(value: string): Rgba | null {
  const m = FN.exec(value);
  if (!m) return null;
  const parts = m[2]!.split(/[\s,/]+/).filter(Boolean);
  if (parts.length !== 3 && parts.length !== 4) return null;
  const alpha = parts.length === 4 ? component(parts[3]!, 1) : 1;
  if (alpha === null) return null;
  const a = clamp(alpha, 0, 1);
  if (m[1]!.toLowerCase() === 'rgb') {
    const c = parts.slice(0, 3).map((p) => component(p, 255));
    if (c.some((x) => x === null)) return null;
    const [r, g, b] = c.map((x) => clamp(x!, 0, 255)) as [number, number, number];
    return { r, g, b, a };
  }
  const h = Number(parts[0]);
  const s = component(parts[1]!, 1);
  const l = component(parts[2]!, 1);
  if (!Number.isFinite(h) || s === null || l === null) return null;
  const [r, g, b] = hslToRgb(((h % 360) + 360) % 360, clamp(s, 0, 1), clamp(l, 0, 1));
  return { r, g, b, a };
}

export function parseColor(value: string): Rgba | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return hex(v) ?? fn(v);
}

const overWhite = ({ r, g, b, a }: Rgba): Rgba => ({
  r: r * a + 255 * (1 - a),
  g: g * a + 255 * (1 - a),
  b: b * a + 255 * (1 - a),
  a: 1,
});

function luminance(c: Rgba): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const { r, g, b } = overWhite(c);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const WHITE = { r: 255, g: 255, b: 255, a: 1 };
const DARK = { r: 17, g: 17, b: 17, a: 1 };

export function pickOnColor(background: string): '#ffffff' | '#111111' {
  const bg = parseColor(background);
  if (!bg) return '#ffffff';
  return contrastRatio(WHITE, bg) >= contrastRatio(DARK, bg) ? '#ffffff' : '#111111';
}
