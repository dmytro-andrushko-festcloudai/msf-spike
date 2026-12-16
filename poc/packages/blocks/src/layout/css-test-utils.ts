/** The one rule of the header that may clip: the text for screen readers, 1px, absolute, clipping only itself. */
export const VISUALLY_HIDDEN = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;';

const squash = (body: string) => body.replace(/\s+/g, '');

/** The `.sr` rules of a stylesheet, as written. */
export const srRules = (css: string): string[] => css.match(/\.sr\s*\{[^}]*\}/g) ?? [];

/** The stylesheet without the visually hidden rule, and only when that rule is exactly the one allowed. */
export function withoutVisuallyHidden(css: string): string {
  return srRules(css).reduce((rest, rule) => (squash(/\{([^}]*)\}/.exec(rule)![1]!) === VISUALLY_HIDDEN ? rest.replace(rule, '') : rest), css);
}
