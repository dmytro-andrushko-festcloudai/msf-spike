import type { AnchorHTMLAttributes, Ref } from 'react';

// Defence in depth beyond schema validation: tenant and agent content must never yield a script-capable URL.
export function isSafeHref(href: string | undefined): href is string {
  if (!href) return false;
  if (href.startsWith('https://')) return true;
  return href.startsWith('/') && !href.startsWith('//') && !href.startsWith('/\\');
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href?: string; ref?: Ref<HTMLElement> | null };

export function Link({ href, children, ref, ...rest }: LinkProps) {
  if (!isSafeHref(href)) {
    return (
      <span className={rest.className} ref={ref}>
        {children}
      </span>
    );
  }
  return (
    <a href={href} ref={ref as Ref<HTMLAnchorElement>} {...rest}>
      {children}
    </a>
  );
}
