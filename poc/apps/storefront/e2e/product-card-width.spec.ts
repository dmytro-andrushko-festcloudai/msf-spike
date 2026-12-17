import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const PORT = process.env.E2E_PORT ?? '3100';
const ORIGIN = `http://localhost:${PORT}`;
const HOST = `card-width.localhost:${PORT}`;
const SHOTS = process.env.CARD_SHOTS;
const token = () => signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' });

let provisioned = false;

async function provision(request: APIRequestContext) {
  if (provisioned) return;
  provisioned = true;
  const res = await request.post(`${ORIGIN}/api/provision`, {
    headers: { authorization: `Bearer ${await token()}` },
    data: { name: 'Card width', subdomain: 'card-width', templateId: 'tpl-fashion', catalogId: 'col-drinks' },
  });
  const job = await res.json();
  expect(job.status).toBe('done');
  const published = await request.post(`${ORIGIN}/api/stores/${job.storeId}/publish`, { headers: { authorization: `Bearer ${await token()}` }, data: {} });
  expect(published.status()).toBe(200);
}

for (const width of [1920, 1280, 390]) {
  test(`home cards of a shop made from a template stay within the token width at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 900 });
    await provision(request);
    await page.goto(`http://${HOST}/`);
    const cards = page.locator('[data-product-card]');
    await expect(cards.first()).toBeVisible();
    const max = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--product-card-max-width')));
    expect(max).toBe(280);
    const boxes = await cards.evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent).map((e) => e.getBoundingClientRect().toJSON()));
    expect(boxes.length).toBeGreaterThan(1);
    for (const b of boxes) expect(b.width).toBeLessThanOrEqual(280.5);
    const left = Math.min(...boxes.map((b) => b.left));
    const right = Math.max(...boxes.map((b) => b.right));
    expect(Math.abs(left - (width - right))).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}-${width}.png`, fullPage: true });
  });
}
