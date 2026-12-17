import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const PORT = process.env.E2E_PORT ?? '3100';
const ORIGIN = `http://localhost:${PORT}`;
const HOST = `product-pictures.localhost:${PORT}`;
const SHOTS = process.env.PICTURE_SHOTS;
const token = () => signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' });

let provisioned = false;

async function provision(request: APIRequestContext) {
  if (provisioned) return;
  provisioned = true;
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: { authorization: `Bearer ${await token()}` },
    data: { name: 'Product pictures', subdomain: 'product-pictures', templateId: 'tpl-fashion', catalogId: 'col-drinks' },
  });
  const job = await res.json();
  expect(job.status).toBe('done');
  const published = await request.post(`${ORIGIN}/api/stores/${job.storeId}/publish`, { headers: { authorization: `Bearer ${await token()}` }, data: {} });
  expect(published.status()).toBe(200);
}

for (const width of [1280, 390]) {
  test(`home cards show a loaded picture inside the card width at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    await provision(request);
    await page.goto(`http://${HOST}/`);
    const cards = page.locator('[data-product-card]');
    await expect(cards.first()).toBeVisible();
    const images = page.locator('[data-product-card] img[src^="/stock/product-"]');
    expect(await images.count()).toBe(await cards.count());
    await expect.poll(() => images.evaluateAll((els) => els.every((e) => (e as HTMLImageElement).complete))).toBe(true);
    const sizes = await images.evaluateAll((els) => els.map((e) => ({ natural: (e as HTMLImageElement).naturalWidth, alt: (e as HTMLImageElement).alt, box: e.getBoundingClientRect().toJSON() })));
    for (const s of sizes) {
      expect(s.natural).toBeGreaterThan(0);
      expect(s.alt).not.toBe('');
      expect(Math.abs(s.box.width - s.box.height)).toBeLessThanOrEqual(1);
    }
    for (const b of await cards.evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).map((e) => e.getBoundingClientRect().width))) expect(b).toBeLessThanOrEqual(280.5);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}-${width}.png`, fullPage: true });
  });
}
