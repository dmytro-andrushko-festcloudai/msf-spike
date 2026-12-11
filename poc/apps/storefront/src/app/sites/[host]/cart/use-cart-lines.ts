'use client';

import { useEffect, useState } from 'react';
import { CART_EVENT, readCart, type CartLine } from '@msf/blocks';

export function useCartLines(): CartLine[] {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    const sync = () => setLines(readCart());
    sync();
    window.addEventListener(CART_EVENT, sync);
    return () => window.removeEventListener(CART_EVENT, sync);
  }, []);
  return lines;
}
