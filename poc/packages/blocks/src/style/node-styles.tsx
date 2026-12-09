import type { StyleAtom } from './style-of';

// React 19 hoists <style href precedence> into <head> and renders one tag per href, so
// identical atoms from any number of nodes collapse into one rule.
export function NodeStyles({ atoms, custom }: { atoms: StyleAtom[]; custom?: StyleAtom }) {
  return (
    <>
      {atoms.map((atom) => (
        <style key={atom.href} href={atom.href} precedence="msf">
          {atom.css}
        </style>
      ))}
      {custom && (
        <style href={custom.href} precedence="msf">
          {custom.css}
        </style>
      )}
    </>
  );
}
