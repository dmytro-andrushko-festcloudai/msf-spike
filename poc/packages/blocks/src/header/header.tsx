import { Link } from '../link';
import styles from './header.module.css';

export interface HeaderProps {
  logoText: string;
  links: { label: string; href: string }[];
}

export function Header({ logoText, links }: HeaderProps) {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.logo}>
        {logoText}
      </Link>
      <nav className={styles.nav}>
        {links.map((l, i) => (
          <Link key={i} href={l.href} className={styles.link}>
            {l.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
