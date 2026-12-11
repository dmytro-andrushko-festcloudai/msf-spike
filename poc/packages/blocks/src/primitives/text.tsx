import { createElement, type ReactNode } from 'react';
import { formatMoney, PRODUCT_TEXT_SOURCES } from '@msf/block-schema';
import { useProduct, type ProductContext } from '../product/context';
import { NodeStyles } from '../style/node-styles';
import { effectiveProps, styleOf } from '../style/style-of';
import { adaptiveClasses, refOf, type PrimitiveProps } from './shared';
import styles from './text.module.css';

const VARIANTS = ['h1', 'h2', 'h3', 'body', 'small'] as const;
const TAG: Record<(typeof VARIANTS)[number], string> = { h1: 'h1', h2: 'h2', h3: 'h3', body: 'p', small: 'small' };

export interface TextProps extends PrimitiveProps {
  text: string;
  source?: (typeof PRODUCT_TEXT_SOURCES)[number];
  /** The page's product, used when no provider above supplies one. */
  product?: ProductContext;
}

function boundContent(source: NonNullable<TextProps['source']>, p: ProductContext): ReactNode {
  switch (source) {
    case 'product.name':
      return p.name;
    case 'product.price':
      return formatMoney({ amount: p.price, currency: p.currency });
    case 'product.compareAtPrice':
      return p.compareAtPrice !== undefined && p.compareAtPrice > p.price ? <s>{formatMoney({ amount: p.compareAtPrice, currency: p.currency })}</s> : null;
    case 'product.description':
      return p.description;
    case 'product.sku':
      return p.sku;
    case 'product.stockStatus':
      return p.stock === 0 ? 'Out of stock' : 'In stock';
  }
}

export function Text({ id, text, source, product: pageProduct, editor, dragRef, ...props }: TextProps) {
  const product = useProduct() ?? pageProduct;
  let content: ReactNode = text;
  if (source) {
    if (!product) return null;
    content = boundContent(source, product);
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
      {createElement(TAG[desktop], { className: classes, ref: refOf(editor, dragRef) }, content)}
    </>
  );
}
