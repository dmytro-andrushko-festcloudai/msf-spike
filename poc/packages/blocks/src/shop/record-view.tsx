'use client';

import { useEffect } from 'react';
import { recordRecent } from './recent';

/** Notes in the visitor's browser that this product was opened; it draws nothing. */
export function RecordView({ productId }: { productId: string }): null {
  useEffect(() => recordRecent(productId), [productId]);
  return null;
}
