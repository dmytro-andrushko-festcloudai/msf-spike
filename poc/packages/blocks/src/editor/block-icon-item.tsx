import type { ReactNode } from 'react';
import { blockDefinitions, type BlockType } from '@msf/block-schema';
import { BLOCK_ICON_SVG } from '../block-icons-data';
import styles from './block-icon-item.module.css';

export const iconDataUrl = (type: string): string | undefined => {
  const svg = BLOCK_ICON_SVG[type];
  return svg === undefined ? undefined : `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

export const labelOf = (name: string) => blockDefinitions[name as BlockType]?.label ?? name;

/** The caption under a section's picture, drawn like the name under a block's icon. */
export function SectionCaption({ name }: { name: string }) {
  return <span className={styles.caption}>{labelOf(name)}</span>;
}

/** A tile of the Add panel: the icon of the block above its name. A section has no icon: the card it came with (its picture) goes in a marked wrapper, one per row. */
export function BlockIconItem({ name, children }: { name: string; children: ReactNode }) {
  const src = iconDataUrl(name);
  if (!src) return <div data-msf-section className={styles.section}>{children}</div>;
  return (
    <div className={styles.tile}>
      <div className={styles.box}>
        <img className={styles.icon} src={src} alt="" aria-hidden />
      </div>
      <span className={styles.name}>{labelOf(name)}</span>
    </div>
  );
}
