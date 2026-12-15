import type { ReactNode } from 'react';
import { BLOCK_ICON_SVG } from '../block-icons-data';
import styles from './block-icon-item.module.css';

export const iconDataUrl = (type: string): string | undefined => {
  const svg = BLOCK_ICON_SVG[type];
  return svg === undefined ? undefined : `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

/** A card of the Add panel with the icon of its block beside it; a section has no icon and keeps its own card. */
export function BlockIconItem({ name, children }: { name: string; children: ReactNode }) {
  const src = iconDataUrl(name);
  if (!src) return <>{children}</>;
  return (
    <div className={styles.row}>
      <img className={styles.icon} src={src} alt="" aria-hidden />
      <div className={styles.card}>{children}</div>
    </div>
  );
}
