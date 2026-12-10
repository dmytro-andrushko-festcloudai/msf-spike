import { describe, expectTypeOf, it } from 'vitest';
import type { ProductCardData } from '@poc/blocks';
import type { Product } from '@poc/data';

describe('ProductCardData', () => {
  it('accepts the data package Product', () => {
    expectTypeOf<Product>().toExtend<ProductCardData>();
    expectTypeOf<Product[]>().toExtend<ProductCardData[]>();
  });
});
