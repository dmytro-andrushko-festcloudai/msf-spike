import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ValidationError, createMockData } from './index';

const tenant = 'tenant-b';
const site = 'store-b1';
const customer = { name: 'Ann', phone: '+380 (50) 123-45-67' };

describe('orders', () => {
  it('takes price and name from the server', async () => {
    const data = createMockData();
    const product = (await data.shop.products(tenant, site)).find((p) => p.id === 'gr-1')!;
    const order = await data.shop.placeOrder(tenant, site, {
      ...customer,
      lines: [{ productId: 'gr-1', quantity: 2, price: 1, name: 'Cheap' }],
    });
    expect(order.lines).toEqual([{ productId: 'gr-1', name: product.name, price: product.price.amount, quantity: 2 }]);
    expect(order.total).toBe(Math.round(product.price.amount * 2 * 100) / 100);
  });

  it('two orders for the same visible product both succeed', async () => {
    const data = createMockData();
    const input = { ...customer, lines: [{ productId: 'gr-2', quantity: 1 }] };
    const results = await Promise.allSettled([data.shop.placeOrder(tenant, site, input), data.shop.placeOrder(tenant, site, input)]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled']);
    const numbers = (await data.shop.orders(tenant, site)).map((o) => o.number);
    expect(numbers).toEqual([2, 1]);
  });

  it('rejects a hidden product with its name and saves nothing', async () => {
    const data = createMockData();
    const name = (await data.shop.products(tenant, site)).find((p) => p.id === 'gr-3')!.name;
    await data.shop.updateProduct(tenant, site, 'gr-3', { hidden: true });
    const attempt = data.shop.placeOrder(tenant, site, { ...customer, lines: [{ productId: 'gr-1', quantity: 1 }, { productId: 'gr-3', quantity: 1 }] });
    await expect(attempt).rejects.toThrow(ValidationError);
    await expect(attempt).rejects.toThrow(name);
    expect(await data.shop.orders(tenant, site)).toEqual([]);
  });

  it('rejects an unknown product by id', async () => {
    const data = createMockData();
    await expect(data.shop.placeOrder(tenant, site, { ...customer, lines: [{ productId: 'missing', quantity: 1 }] })).rejects.toThrow(
      'A product in your cart is no longer available',
    );
  });

  it('rejects bad customer fields and bad lines', async () => {
    const data = createMockData();
    const line = { productId: 'gr-1', quantity: 1 };
    const bad = [
      { ...customer, name: '   ' },
      { ...customer, name: 'x'.repeat(101) },
      { ...customer, phone: 'call me' },
      { ...customer, lines: [] },
      { ...customer, lines: Array.from({ length: 51 }, (_, i) => ({ productId: `p-${i + 1}`, quantity: 1 })) },
      { ...customer, lines: [line, line] },
      { ...customer, lines: [{ productId: 'gr-1', quantity: 0 }] },
      { ...customer, lines: [{ productId: 'gr-1', quantity: 100 }] },
      { ...customer, lines: [{ productId: 'gr-1', quantity: 1.5 }] },
    ];
    for (const input of bad) {
      await expect(data.shop.placeOrder(tenant, site, input)).rejects.toThrow(ValidationError);
    }
    expect(await data.shop.orders(tenant, site)).toEqual([]);
  });

  it('a price changed after adding to cart uses the current price of the site', async () => {
    const data = createMockData();
    const before = (await data.shop.products(tenant, site)).find((p) => p.id === 'gr-4')!.price.amount;
    await data.shop.updateProduct(tenant, site, 'gr-4', { price: before + 5 });
    const order = await data.shop.placeOrder(tenant, site, { ...customer, lines: [{ productId: 'gr-4', quantity: 1 }] });
    expect(order.lines[0]!.price).toBe(before + 5);
  });

  it('a change of the platform price does not reach a site that has imported the product', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'orders-'));
    const statePath = join(dir, 'state.json');
    const first = createMockData({ statePath });
    const before = (await first.shop.products(tenant, site)).find((p) => p.id === 'gr-4')!.price.amount;
    await first.shop.updateProduct(tenant, site, 'gr-4', { hidden: false });
    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    raw.products.find((p: { id: string }) => p.id === 'gr-4').price = before + 5;
    writeFileSync(statePath, JSON.stringify(raw));
    const data = createMockData({ statePath });
    const order = await data.shop.placeOrder(tenant, site, { ...customer, lines: [{ productId: 'gr-4', quantity: 1 }] });
    expect(order.lines[0]!.price).toBe(before);
  });
});
