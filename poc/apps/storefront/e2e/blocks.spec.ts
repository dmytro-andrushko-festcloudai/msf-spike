import { expect, test, type APIRequestContext } from '@playwright/test';
import { BLOCK_TYPES, EMBED_FRAME_SOURCES, SECTION_TYPES, blockDefinitions, listBlockMeta } from '@msf/block-schema';
import { signPreviewToken, signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';

const platform = () => signToken({ sub: 'ops', tenantId: 'platform', role: 'platform' });
const tenant = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function blocksToken(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization: `Bearer ${await platform()}` },
    data: { scope: 'blocks' },
  });
  expect(res.status()).toBe(200);
  const { url } = (await res.json()) as { url: string };
  const pt = new URL(url, STOREFRONT).searchParams.get('pt');
  expect(pt).toBeTruthy();
  return pt!;
}

test('GET /api/blocks gives a section a previewUrl that returns a PNG and every other block an iconUrl that returns an SVG', async ({ request }) => {
  const res = await request.get(`${STOREFRONT}/api/blocks`);
  expect(res.status()).toBe(200);
  const blocks = (await res.json()) as { type: string; label: string; previewUrl?: string; iconUrl?: string }[];
  expect(blocks.map((b) => b.type)).toEqual(listBlockMeta().map((m) => m.type));
  expect(blocks.length).toBeGreaterThanOrEqual(BLOCK_TYPES.length);
  for (const b of blocks) {
    const isSection = (SECTION_TYPES as readonly string[]).includes(b.type);
    const url = isSection ? b.previewUrl : b.iconUrl;
    expect(isSection ? b.iconUrl : b.previewUrl, b.type).toBeUndefined();
    expect(url, b.type).toBe(isSection ? `/block-previews/${b.type}.png` : `/block-icons/${b.type}.svg`);
    const file = await request.get(`${STOREFRONT}${url}`);
    expect(file.status(), b.type).toBe(200);
    expect(file.headers()['content-type'], b.type).toBe(isSection ? 'image/png' : 'image/svg+xml');
  }
});

test('/_blocks/Divider without pt is 403', async ({ request }) => {
  for (const path of ['/_blocks/Divider', '/_blocks']) {
    const res = await request.get(`${STOREFRONT}${path}`);
    expect(res.status(), path).toBe(403);
    expect(await res.text(), path).toBe('Forbidden');
  }
});

test('/_blocks/Divider?variant=0 with a platform preview token renders the divider example', async ({ request }) => {
  const pt = await blocksToken(request);
  const res = await request.get(`${STOREFRONT}/_blocks/Divider?variant=0&theme=store-a&pt=${pt}`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toContain('<hr');
  expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
  expect(res.headers()['cache-control']).toContain('no-store');
  expect(res.headers()['content-security-policy']).toBe(`frame-ancestors ${HARNESS}; frame-src ${EMBED_FRAME_SOURCES.join(' ')}`);

  const index = await request.get(`${STOREFRONT}/_blocks?pt=${pt}`);
  expect(index.status()).toBe(200);
  for (const type of BLOCK_TYPES) expect(await index.text()).toContain(`/_blocks/${type}?`);
});

test('a tenant session cannot get a blocks token', async ({ request }) => {
  const res = await request.post(`${STOREFRONT}/api/preview-links`, {
    headers: { authorization: `Bearer ${await tenant()}` },
    data: { scope: 'blocks' },
  });
  expect(res.status()).toBe(403);
});

test('a preview-scope token does not open /_blocks', async ({ request }) => {
  const pt = await signPreviewToken({ storeId: 'store-a', slug: 'home', scope: 'preview' });
  expect((await request.get(`${STOREFRONT}/_blocks/Divider?pt=${pt}`)).status()).toBe(403);
  expect((await request.get(`${STOREFRONT}/_blocks?pt=${pt}`)).status()).toBe(403);
});

test('bad type or variant is a 404, never a crash', async ({ request }) => {
  const pt = await blocksToken(request);
  const paths = [
    '/_blocks/Divider?variant=999',
    '/_blocks/Divider?variant=-1',
    '/_blocks/Divider?variant=1.5',
    '/_blocks/Divider?variant=abc',
    '/_blocks/__proto__',
    '/_blocks/constructor',
    '/_blocks/toString',
    '/_blocks/nope',
  ];
  for (const path of paths) {
    const res = await request.get(`${STOREFRONT}${path}${path.includes('?') ? '&' : '?'}pt=${pt}`);
    expect(res.status(), path).toBe(404);
  }
  for (const theme of ['nope', '__proto__', 'constructor', 'toString']) {
    const res = await request.get(`${STOREFRONT}/_blocks/Divider?theme=${theme}&pt=${pt}`);
    expect(res.status(), theme).toBe(200);
    expect(await res.text(), theme).toContain('--color-primary-default:#0b5fff');
  }
});

test('the example popup opens as a modal window at the start, and reopens from a click on a control and closes on its Close button and on a click outside', async ({ page, request }) => {
  const pt = await blocksToken(request);
  await page.goto(`${STOREFRONT}/_blocks/Modal?variant=0&theme=store-a&pt=${pt}`);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute('aria-modal', 'true');
  expect(await dialog.evaluate((el) => !!el.closest('#msf-portal'))).toBe(true);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();

  await page.evaluate(() => {
    const opener = document.createElement('button');
    opener.id = 'test-opener';
    opener.setAttribute('data-msf-action', 'invoke');
    opener.setAttribute('data-msf-target', 'Modal-0');
    opener.setAttribute('data-msf-method', 'open');
    opener.textContent = 'Open';
    document.body.prepend(opener);
  });
  await page.locator('#test-opener').click();
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#test-opener')).toBeFocused();

  await page.locator('#test-opener').click();
  await expect(dialog).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(dialog).toBeHidden();
});

test('the example accordion opens one answer at a time, answers Enter, Space, Tab, arrows, Home and End, and keeps every answer in the page HTML', async ({ page, request }) => {
  const pt = await blocksToken(request);
  const url = `${STOREFRONT}/_blocks/Accordion?variant=0&theme=store-a&pt=${pt}`;
  const html = await (await request.get(url)).text();
  expect(html).toContain('Add a product to the cart and check out.');
  expect(html).toContain('From 1 to 3 days.');

  await page.goto(url);
  const first = page.getByRole('button', { name: 'How do I order?' });
  const second = page.getByRole('button', { name: 'How long does delivery take?' });
  await expect(first).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Add a product to the cart and check out.')).toBeVisible();
  await expect(page.getByText('From 1 to 3 days.')).toBeHidden();
  await second.click();
  await expect(page.getByText('From 1 to 3 days.')).toBeVisible();
  await expect(first).toHaveAttribute('aria-expanded', 'false');
  await second.focus();
  await page.keyboard.press('Enter');
  await expect(second).toHaveAttribute('aria-expanded', 'false');
  await page.keyboard.press('Space');
  await expect(second).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Shift+Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(second).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(first).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(second).toBeFocused();
  await page.keyboard.press('Home');
  await expect(first).toBeFocused();
  await page.keyboard.press('End');
  await expect(second).toBeFocused();
});

test('without script every accordion answer is shown by the no-script rule even though its panel is hidden', async ({ browser, request }) => {
  const pt = await blocksToken(request);
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(`${STOREFRONT}/_blocks/Accordion?variant=0&theme=store-a&pt=${pt}`);
  const panels = plain.locator('[data-msf-accordion-panel]');
  await expect(panels).toHaveCount(2);
  for (const panel of await panels.all()) await expect(panel).toBeVisible();
  await context.close();
});

test('the example product list searches, sorts and shows the number of products it found', async ({ page, request }) => {
  const pt = await blocksToken(request);
  await page.goto(`${STOREFRONT}/_blocks/ProductList?variant=0&theme=store-a&pt=${pt}`);
  const cards = page.locator('[data-product-card]');
  await expect(cards).toHaveCount(5);
  await expect(page.getByText('Showing 5 of 5')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search products' }).fill('zzzz-no-such-product');
  await expect(cards.locator('visible=true')).toHaveCount(0);
  await expect(page.getByText('Nothing found')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search products' }).fill('');
  await expect(cards.locator('visible=true')).toHaveCount(5);
  await page.getByRole('combobox', { name: 'Sort products' }).click();
  await page.getByRole('option', { name: 'Price: low to high' }).click();
  const prices = await cards.locator('p').allTextContents();
  const shown = await cards.evaluateAll((els) => els.sort((a, b) => Number((a as HTMLElement).style.order) - Number((b as HTMLElement).style.order)).map((el) => Number(el.querySelector('p')!.textContent!.split(/\s/)[0])));
  expect(prices.length).toBe(5);
  expect(shown).toEqual([...shown].sort((a, b) => a - b));
});

test('the example carousel scrolls by its arrows and dots, and the arrows stop at the ends', async ({ page, request }) => {
  const pt = await blocksToken(request);
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto(`${STOREFRONT}/_blocks/Carousel?variant=0&theme=store-a&pt=${pt}`);
  const track = page.locator('[data-carousel-track]');
  await expect(track.locator('> *')).toHaveCount(4);
  const next = page.getByRole('button', { name: 'Next slide' });
  const previous = page.getByRole('button', { name: 'Previous slide' });
  await expect(next).toBeVisible();
  await expect(previous).toBeDisabled();
  await expect(page.getByRole('button', { name: /^Go to slide/ })).toHaveCount(2);

  await next.click();
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
  await expect(next).toBeDisabled();
  await previous.click();
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBe(0);

  await page.setViewportSize({ width: 500, height: 800 });
  await expect(page.getByRole('button', { name: /^Go to slide/ })).toHaveCount(4);
});

test('a list shows its items a page at a time and turns the pages', async ({ page, request }) => {
  const pt = await blocksToken(request);
  await page.goto(`${STOREFRONT}/_blocks/List?variant=0&theme=store-a&pt=${pt}`);
  const items = page.locator('[data-list-item]');
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText('First item');
  await expect(items.first()).toContainText('A short description.');
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await expect(items.locator('visible=true')).toHaveCount(2);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(items.locator('visible=true')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await page.getByRole('button', { name: 'Previous page' }).click();
  await expect(items.locator('visible=true')).toHaveCount(2);
});

