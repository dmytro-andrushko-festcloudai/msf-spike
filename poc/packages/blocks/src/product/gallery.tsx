'use client';

import { useState } from 'react';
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
        <div className={styles.thumbs}>
          {images.map((src, i) => (
            <button
              key={src}
              type="button"
              className={`${styles.thumb} ${src === current ? styles.selected : ''}`}
              aria-label={`${t('photo', locale)} ${i + 1}`}
              aria-pressed={src === current}
              onClick={editor ? undefined : () => setSelected(i)}
            >
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
