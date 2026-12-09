import type { StyleAtom } from './style-of';

// React 19 hoists <style href precedence> and merges same-precedence tags into one
// <style data-href="a-x a-y">, so identical atoms from any number of nodes collapse into one rule.
// It never removes or rewrites a hoisted tag, so on the editor canvas an edited customCss would
// go stale: there the custom rule is a plain <style> that follows the block.
export function NodeStyles({ atoms, custom, editor = false }: { atoms: StyleAtom[]; custom?: StyleAtom; editor?: boolean }) {
  return (
    <>
      {atoms.map((atom) => (
        <style key={atom.href} href={atom.href} precedence="msf">
          {atom.css}
        </style>
      ))}
      {custom &&
        (editor ? (
          <style key={custom.href}>{custom.css}</style>
        ) : (
          <style href={custom.href} precedence="msf">
            {custom.css}
          </style>
        ))}
    </>
  );
}
