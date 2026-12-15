export type Sides = [string, string, string, string];

/** The four sides, top, right, bottom, left, of a spacing value written with one to four sizes. */
export function splitSides(value: unknown): Sides | undefined {
  if (typeof value !== 'string' || value === '') return undefined;
  const parts = value.split(' ');
  if (parts.length > 4 || parts.some((part) => part === '')) return undefined;
  const [top, right = top, bottom = top, left = right] = parts as [string, ...string[]];
  return [top, right, bottom, left];
}

/** The shortest spacing value that means these sides. */
export function joinSides([top, right, bottom, left]: Sides): string {
  if (left !== right) return `${top} ${right} ${bottom} ${left}`;
  if (bottom !== top) return `${top} ${right} ${bottom}`;
  return right !== top ? `${top} ${right}` : top;
}
