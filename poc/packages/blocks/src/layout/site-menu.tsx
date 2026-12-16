import { hasUserInfo } from '@msf/block-schema';
import { isSafeHref } from '../link';
import styles from './site-header.module.css';

export interface MenuItem {
  label: string;
  href: string;
}

export interface HeaderButton extends MenuItem {
  newTab?: boolean;
}

/** An address of the header and the footer: safe, and with no user name in it. */
export const isSiteHref = (href: string | undefined): href is string => isSafeHref(href) && !hasUserInfo(href);

/** The items that can be drawn: a text and an address that is safe to follow. The schema checks the same, so this is the second line of defence. */
export const usableItems = (items: readonly MenuItem[] | undefined): MenuItem[] =>
  (Array.isArray(items) ? items : []).filter((i) => typeof i?.label === 'string' && i.label.trim() !== '' && isSiteHref(i.href));

/** The one menu list: the desktop row and the panel of the burger both draw it from the same items. */
export function MenuList({ items, className, onNavigate }: { items: readonly MenuItem[]; className?: string; onNavigate?(): void }) {
  return (
    <ul className={className ?? styles.menuList}>
      {items.map((item, i) => (
        <li key={`${i}:${item.href}`}>
          <a href={item.href} onClick={onNavigate}>
            {item.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The header button is a plain link. */
export function ButtonLink({ button, className, onNavigate }: { button: HeaderButton; className?: string; onNavigate?(): void }) {
  return (
    <a className={className} href={button.href} onClick={onNavigate} {...(button.newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {button.label}
    </a>
  );
}
