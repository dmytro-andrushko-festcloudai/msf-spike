import type { AnchorHTMLAttributes, Ref } from 'react';
import { isSafeHrefValue } from '@poc/block-schema';

// Defence in depth beyond schema validation: tenant and agent content must never yield a script-capable URL.
export function isSafeHref(href: string | undefined): href is string {
  return isSafeHrefValue(href);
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
