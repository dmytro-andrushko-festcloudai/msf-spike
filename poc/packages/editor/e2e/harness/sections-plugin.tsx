import type { ReactNode } from 'react';
import { Drawer, blocksPlugin, outlinePlugin, type Plugin } from '@puckeditor/core';
import { SECTION_TYPES, blockDefinitions, type BlockType } from '@msf/block-schema';
import { hasPreview, previewUrl } from '../../../../apps/storefront/src/lib/block-previews';
import styles from './sections-plugin.module.css';

export function DrawerCard({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={styles.card}>
      {hasPreview(name) && (
        <img className={styles.cardImage} src={previewUrl(name)} alt={blockDefinitions[name as BlockType]?.label ?? name} loading="lazy" />
      )}
      {children}
    </div>
  );
}

const SectionsIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="3" width="18" height="6" rx="1" />
    <rect x="3" y="11" width="18" height="4" rx="1" />
    <rect x="3" y="17" width="18" height="4" rx="1" />
  </svg>
);

export const sectionsPlugin = (): Plugin => ({
  name: 'sections',
  label: 'Sections',
  icon: SectionsIcon,
  render: () => (
    <div className={styles.sectionsTab}>
      <Drawer>
        {SECTION_TYPES.map((type) => (
          <Drawer.Item key={type} name={type} label={blockDefinitions[type].label}>
            {DrawerCard}
          </Drawer.Item>
        ))}
      </Drawer>
    </div>
  ),
});

// Puck always prepends its own Blocks and Outline and appends the given plugins, so Sections alone would come last.
// A plugin that repeats a name is moved to the end, so listing all three in the wanted order gives that order.
export const EDITOR_PLUGINS: Plugin[] = [blocksPlugin(), sectionsPlugin(), outlinePlugin()];
