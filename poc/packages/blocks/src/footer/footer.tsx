import { Link } from '../link';
import styles from './footer.module.css';

export interface FooterProps {
  copyright: string;
  links: { label: string; href: string }[];
}

export function Footer({ copyright, links }: FooterProps) {
  return (
    <footer className={styles.footer}>
      <nav className={styles.nav}>
        {links.map((l, i) => (
          <Link key={i} href={l.href} className={styles.link}>
            {l.label}
          </Link>
        ))}
      </nav>
      <p className={styles.copyright}>{copyright}</p>
    </footer>
  );
}
