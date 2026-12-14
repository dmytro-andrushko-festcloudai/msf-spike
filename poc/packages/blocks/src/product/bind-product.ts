import type { PageNode } from '@msf/block-schema';
import type { ProductContext } from './context';

const isNode = (v: unknown): v is PageNode =>
  typeof v === 'object' && v !== null && typeof (v as PageNode).type === 'string' && typeof (v as PageNode).props === 'object' && (v as PageNode).props !== null;

const PRODUCT_ACTIONS = ['addToCart', 'toggleWishlist'];

const isBound = (node: PageNode) => node.props.source !== undefined || ((node.type === 'Button' || node.type === 'Image') && PRODUCT_ACTIONS.includes(node.props.action as string));

/**
 * A copy of the tree where every bound node (a `source`, or an addToCart or toggleWishlist action) carries `product` as a prop. The
 * result is for rendering only: never save or validate it.
 */
export function bindProduct(nodes: PageNode[], product: ProductContext): PageNode[] {
  return nodes.map((node) => {
    const props: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node.props)) {
      props[key] = Array.isArray(value) && value.every(isNode) ? bindProduct(value, product) : value;
    }
    if (isBound(node)) props.product = product;
    return { ...node, props: props as PageNode['props'] };
  });
}
