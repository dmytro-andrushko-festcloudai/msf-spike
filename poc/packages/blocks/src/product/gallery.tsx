'use client';

import { useState } from 'react';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { t } from '../i18n/t';
import { isSafeHref } from '../link';
import type { ProductContext } from './context';
import styles from './product.module.css';

export interface ProductGalleryProps {
  product?: ProductContext;
  thumbnails: 'bottom' | 'left';
  aspectRatio: string;
  locale?: string;
  editor?: boolean;
}

export function ProductGallery({ product, thumbnails, aspectRatio, locale, editor }: ProductGalleryProps) {
  const [selected, setSelected] = useState(0);
  if (!product) return null;
  const images = product.images.filter(isSafeHref);
  const current = images[selected] ?? images[0];
  return (
    <div className={`${styles.gallery} ${thumbnails === 'left' ? styles.thumbsLeft : ''} ${editor ? styles.inert : ''}`}>
      {current ? (
        <img className={styles.photo} style={{ aspectRatio }} src={current} alt={product.name} />
      ) : (
        <div className={`${styles.photo} ${styles.noPhoto}`} style={{ aspectRatio }}>
          {t('noPhoto', locale)}
        </div>
      )}
      {images.length > 1 && (
        <ToggleGroup
          className={styles.thumbs}
          aria-label={product.name}
          value={[String(images[selected] ? selected : 0)]}
          onValueChange={(value) => {
            // Pressing the chosen thumbnail again would clear the group; one photo always stays chosen.
            if (!editor && value[0] !== undefined) setSelected(Number(value[0]));
          }}
        >
          {images.map((src, i) => (
            <Toggle key={src} value={String(i)} className={`${styles.thumb} ${i === (images[selected] ? selected : 0) ? styles.selected : ''}`} aria-label={`${t('photo', locale)} ${i + 1}`}>
              <img src={src} alt="" />
            </Toggle>
          ))}
        </ToggleGroup>
      )}
    </div>
  );
}
