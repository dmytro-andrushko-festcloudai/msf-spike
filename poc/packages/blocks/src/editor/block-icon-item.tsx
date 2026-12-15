import type { ReactNode } from 'react';
import { blockDefinitions, type BlockType } from '@msf/block-schema';
import { BLOCK_ICON_SVG } from '../block-icons-data';
import styles from './block-icon-item.module.css';

export const iconDataUrl = (type: string): string | undefined => {
  const svg = BLOCK_ICON_SVG[type];
  return svg === undefined ? undefined : `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

/** A tile of the Add panel: the icon of the block above its name. A section has no icon and keeps the card it came with. */
export function BlockIconItem({ name, children }: { name: string; children: ReactNode }) {
  const src = iconDataUrl(name);
  if (!src) return <>{children}</>;
  return (
    <div className={styles.tile}>
      <div className={styles.box}>
        <img className={styles.icon} src={src} alt="" aria-hidden />
      </div>
      <span className={styles.name}>{blockDefinitions[name as BlockType]?.label ?? name}</span>
    </div>
  );
}
