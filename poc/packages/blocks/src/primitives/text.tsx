import { createElement, type ReactNode } from 'react';
import { formatMoney, ITEM_TEXT_SOURCES, PRODUCT_TEXT_SOURCES, SITE_TEXT_SOURCES } from '@msf/block-schema';
import { ItemText } from '../layout/item-context';
import type { ProductContext } from '../product/context';
import { t } from '../i18n/t';
import { NodeStyles } from '../style/node-styles';
import { effectiveProps, styleOf } from '../style/style-of';
import { adaptiveClasses, refOf, type PrimitiveProps } from './shared';
import styles from './text.module.css';

const VARIANTS = ['h1', 'h2', 'h3', 'body', 'small'] as const;
const TAG: Record<(typeof VARIANTS)[number], string> = { h1: 'h1', h2: 'h2', h3: 'h3', body: 'p', small: 'small' };

export interface TextProps extends PrimitiveProps {
  text: string;
  source?: (typeof PRODUCT_TEXT_SOURCES)[number] | (typeof ITEM_TEXT_SOURCES)[number] | (typeof SITE_TEXT_SOURCES)[number];
  product?: ProductContext;
  site?: { email?: string; phone?: string };
  locale?: string;
}

function boundContent(source: (typeof PRODUCT_TEXT_SOURCES)[number], p: ProductContext, locale: string): ReactNode {
  switch (source) {
    case 'product.name':
      return p.name;
    case 'product.price':
      return formatMoney({ amount: p.price, currency: p.currency }, locale);
    case 'product.compareAtPrice':
      return p.compareAtPrice !== undefined && p.compareAtPrice > p.price ? <s>{formatMoney({ amount: p.compareAtPrice, currency: p.currency }, locale)}</s> : null;
    case 'product.description':
      return p.description;
    case 'product.sku':
      return p.sku;
    case 'product.stockStatus':
      return p.stock === 0 ? t('outOfStock', locale) : t('inStock', locale);
  }
}

const isSiteSource = (source: string | undefined): source is (typeof SITE_TEXT_SOURCES)[number] => (SITE_TEXT_SOURCES as readonly string[]).includes(source ?? '');

export function Text({ id, text, source, product, site, locale = 'en', editor, dragRef, ...props }: TextProps) {
  let content: ReactNode = text;
  const itemField = source === 'item.title' ? 'title' : source === 'item.text' ? 'text' : undefined;
  if (isSiteSource(source)) {
    // The editor has no published settings; the block's own text stands in so the owner sees where it goes.
    content = site?.[source === 'site.email' ? 'email' : 'phone'] ?? (editor ? text : null);
    if (content === null || content === '') return null;
  } else if (source && !itemField) {
    if (!product) return null;
    content = boundContent(source as (typeof PRODUCT_TEXT_SOURCES)[number], product, locale);
    if (content === null || content === '') return null;
  }
  const own = { id, ...props };
  const { className, atoms, custom } = styleOf('Text', own, { editor });
  const eff = effectiveProps('Text', own);
  const desktop = VARIANTS.find((v) => v === eff.desktop.variant) ?? 'body';
  const classes = [styles.text, ...adaptiveClasses(styles, eff, 'variant', 'body', VARIANTS), className].join(' ');

  return (
    <>
      <NodeStyles atoms={atoms} custom={custom} editor={editor} />
      {itemField ? (
        <ItemText field={itemField} tag={TAG[desktop]} id={id} className={classes} elRef={refOf(editor, dragRef) as never} />
      ) : (
        createElement(TAG[desktop], { id, className: classes, ref: refOf(editor, dragRef) }, content)
      )}
    </>
  );
}
