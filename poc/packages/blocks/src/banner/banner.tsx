import { Link, isSafeHref } from '../link';
import styles from './banner.module.css';

export interface BannerProps {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export function Banner({ title, subtitle, imageUrl, ctaLabel, ctaHref }: BannerProps) {
  return (
    <section className={styles.banner}>
      {isSafeHref(imageUrl) && <img className={styles.image} src={imageUrl} alt="" />}
      <div className={styles.content}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
        {ctaLabel && ctaHref && (
          <Link href={ctaHref} className={styles.cta}>
            {ctaLabel}
          </Link>
        )}
      </div>
    </section>
  );
}
