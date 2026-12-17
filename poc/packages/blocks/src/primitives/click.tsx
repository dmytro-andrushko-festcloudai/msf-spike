import { onClickOf, type ClickProps } from '@msf/block-schema';
import { isSafeHref } from '../link';
import type { ProductContext } from '../product/context';

export interface ClickRoot {
  /** `undefined`: nothing to click, the caller keeps its own element. */
  tag: 'a' | 'button' | 'span' | undefined;
  type?: 'button' | 'submit';
  attrs: Record<string, string>;
  disabled: boolean;
}

/**
 * What a block's "On click" choice does to its element. Returns `null` when the block must not render at all:
 * a product action on a page without a product. Only attribute names from this list are ever written.
 */
export function clickRoot(props: ClickProps, product: ProductContext | undefined): ClickRoot | null {
  const click = onClickOf(props);
  switch (click.kind) {
    case 'none':
      return { tag: undefined, attrs: {}, disabled: false };
    case 'link':
    case 'scroll': {
      const href = click.kind === 'link' ? click.href : `#${click.id}`;
      if (!isSafeHref(href)) return { tag: 'span', attrs: {}, disabled: false };
      const newTab = click.kind === 'link' && click.newTab;
      return { tag: 'a', attrs: { href, ...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {}) }, disabled: false };
    }
    case 'addToCart':
    case 'toggleWishlist': {
      if (!product) return null;
      return {
        tag: 'button',
        type: 'button',
        attrs: {
          'data-msf-action': click.kind,
          'data-msf-product': product.id,
          'data-msf-name': product.name,
          'data-msf-price': String(product.price),
          ...(click.kind === 'addToCart' && product.images[0] ? { 'data-msf-image': product.images[0] } : {}),
          ...(click.kind === 'addToCart' && product.compareAtPrice !== undefined ? { 'data-msf-compareat': String(product.compareAtPrice) } : {}),
          ...(click.kind === 'addToCart' && click.quantityFrom !== undefined ? { 'data-msf-quantityfrom': click.quantityFrom } : {}),
        },
        disabled: click.kind === 'addToCart' && product.stock === 0,
      };
    }
    case 'invoke':
      return {
        tag: 'button',
        type: 'button',
        attrs: {
          'data-msf-action': 'invoke',
          'data-msf-target': click.target,
          'data-msf-method': click.method,
          ...(click.arg === undefined ? {} : { 'data-msf-arg': click.arg }),
        },
        disabled: false,
      };
    case 'submit':
      return { tag: 'button', type: 'submit', attrs: { 'data-msf-action': 'submit' }, disabled: false };
  }
}

export const clickPropsOf = (props: Record<string, unknown>): ClickProps => {
  const str = (key: string) => (typeof props[key] === 'string' ? (props[key] as string) : undefined);
  return {
    href: str('href'),
    action: str('action'),
    target: str('target'),
    method: str('method'),
    arg: str('arg'),
    quantityFrom: str('quantityFrom'),
    newTab: props.newTab === true,
  };
};
