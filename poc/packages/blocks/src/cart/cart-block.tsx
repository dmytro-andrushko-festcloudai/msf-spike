import type { ReactNode } from 'react';
import { CART_BLOCK } from '@msf/block-schema';
import { t } from '../i18n/t';
import { NodeStyles } from '../style/node-styles';
import { styleOf } from '../style/style-of';
import { refOf, type PrimitiveProps } from '../primitives/shared';
import styles from './cart-block.module.css';

export type CartView = 'cart' | 'checkout' | 'order';

const PLACEHOLDERS = { cart: 'cartPlaceholder', checkout: 'checkoutPlaceholder', order: 'orderPlaceholder' } as const;

export interface CartProps extends PrimitiveProps {
  mediaBase?: string;
  view: CartView;
  locale?: string;
  /** What the host draws for this view; without it the block only marks its place. */
  content?: ReactNode;
}

export function Cart({ id, view, content, locale, editor, dragRef, mediaBase, ...props }: CartProps) {
  const style = styleOf(CART_BLOCK, { id, ...props }, { editor, mediaBase });
  return (
    <>
      <NodeStyles atoms={style.atoms} custom={style.custom} editor={editor} />
      <div id={id} className={`${styles.cart} ${style.className}`} ref={refOf(editor, dragRef)}>
        {content ?? <p className={styles.placeholder}>{view in PLACEHOLDERS ? t(PLACEHOLDERS[view], locale) : ''}</p>}
      </div>
    </>
  );
}
