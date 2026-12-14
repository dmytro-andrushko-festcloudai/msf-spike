import type { ReactNode } from 'react';
import type { BADGE_SOURCES } from '@msf/block-schema';
import { t } from '../i18n/t';
import type { ProductContext } from '../product/context';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from './shared';
import styles from './badge.module.css';

export interface BadgeProps extends PrimitiveProps {
  text: string;
  size?: string;
  dot?: boolean;
  source?: (typeof BADGE_SOURCES)[number];
  product?: ProductContext;
  locale?: string;
}

function boundContent(source: NonNullable<BadgeProps['source']>, p: ProductContext, locale: string): ReactNode {
  if (source === 'product.stockStatus') return p.stock === 0 ? t('outOfStock', locale) : t('inStock', locale);
  if (p.compareAtPrice === undefined || p.compareAtPrice <= p.price) return null;
  const percent = Math.round(((p.compareAtPrice - p.price) / p.compareAtPrice) * 100);
  return percent >= 1 ? `-${percent}%` : null;
}

export function Badge({ id, text, size, dot, source, product, locale = 'en', editor, dragRef, ...props }: BadgeProps) {
  let content: ReactNode = text;
  if (source) {
    if (!product) return null;
    content = boundContent(source, product, locale);
    if (content === null) return null;
  }
  const { className, atoms, custom } = styleOf('Badge', { id, ...props }, { editor });
  const classes = `${styles.badge} ${size === 'sm' ? styles.sm : styles.md} ${className}`;

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      <span id={id} className={classes} ref={refOf(editor, dragRef)}>
        {dot && <span aria-hidden="true" className={styles.dot} />}
        {content}
      </span>
    </>
  );
}
