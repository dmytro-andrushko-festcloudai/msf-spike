import type { AnchorHTMLAttributes } from 'react';

// Defence in depth beyond schema validation: tenant and agent content must never yield a script-capable URL.
export function isSafeHref(href: string | undefined): href is string {
  if (!href) return false;
  if (href.startsWith('https://')) return true;
  return href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/\\');
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href?: string };

export function Link({ href, children, ...rest }: LinkProps) {
  if (!isSafeHref(href)) return <span className={rest.className}>{children}</span>;
  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}
