import { describe, expectTypeOf, it } from 'vitest';
import type { ProductCardData } from '@msf/blocks';
import type { Product } from '@msf/data';

describe('ProductCardData', () => {
  it('accepts the data package Product', () => {
    expectTypeOf<Product>().toExtend<ProductCardData>();
    expectTypeOf<Product[]>().toExtend<ProductCardData[]>();
  });
});
