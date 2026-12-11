'use client';

import { addLine, readCart, writeCart } from '../shop/cart';

export interface AddToCartButtonProps {
  className: string;
  label: string;
  product: { id: string; name: string; price: number; stock?: number };
  editor?: boolean;
}

export function AddToCartButton({ className, label, product, editor }: AddToCartButtonProps) {
  const soldOut = product.stock === 0;
  return (
    <button
      type="button"
      className={className}
      disabled={soldOut}
      onClick={editor ? undefined : () => writeCart(addLine(readCart(), { productId: product.id, name: product.name, price: product.price }))}
    >
      {soldOut ? 'Out of stock' : label}
    </button>
  );
}
