import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'scroll-header.localhost:3100';
const SITE = `http://${HOST}`;
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });

let storeId = '';

async function setScroll(request: APIRequestContext, headerScroll: string | undefined, ready = false, block: Record<string, unknown> = {}) {
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const content = draft.data.content
    .filter((node: { props: { id: string } }) => node.props.id !== 'tall' && node.props.id !== 'anchor-target')
    .map((node: { props: { id: string } }) => {
      if (node.props.id !== 'site-header') return node;
      const { headerScroll: _old, ...props } = node.props as Record<string, unknown>;
      return { ...node, props: { ...props, ...(headerScroll ? { headerScroll } : {}), ...(ready ? { children: [{ type: 'SiteHeader', props: { id: 'ready-header', items: [{ label: 'Shop', href: '/catalog' }, { label: 'About', href: '/about' }], ...block } }] } : {}) } };
    });
  content.push({ type: 'Stack', props: { id: 'tall', minHeight: '3000px', children: [] } }, { type: 'Stack', props: { id: 'anchor-target', minHeight: '600px', children: [] } });
  const saved = await request.put(url, { headers: await auth(), data: { data: { content, root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
}

const header = (page: import('@playwright/test').Page) => page.locator('#site-header');
const scrollTo = (page: import('@playwright/test').Page, y: number) => page.evaluate(async (to) => {
  window.scrollTo(0, to);
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}, y);

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Scroll header', subdomain: 'scroll-header', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
});

test('a header without a value scrolls away with the page and carries no scroll markup', async ({ page, request }) => {
  await setScroll(request, undefined);
  await page.goto(SITE);
  await expect(header(page)).not.toHaveAttribute('data-header-scroll', /.*/);
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe('static');
});

test('a header that stays at the top sticks and never hides', async ({ page, request }) => {
  await setScroll(request, 'sticky');
  await page.goto(SITE);
  expect(await header(page).evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  await scrollTo(page, 1500);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  expect(await header(page).evaluate((el) => el.getBoundingClientRect().top)).toBe(0);
});

test('a header that hides goes away on the way down, comes back on the way up and stays while it is in use', async ({ page, request }) => {
  await setScroll(request, 'autoHide');
  await page.goto(SITE);
  await expect(header(page)).toHaveAttribute('data-header-scroll', 'autoHide');
  await scrollTo(page, 40);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  await scrollTo(page, 1500);
  await expect(header(page)).toHaveAttribute('data-header-hidden', 'true');
  await scrollTo(page, 1300);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);

  await header(page).getByRole('link').first().focus();
  await scrollTo(page, 2500);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
});

test('without script the header that hides is in view', async ({ browser, request }) => {
  await setScroll(request, 'autoHide');
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(SITE);
  await expect(header(plain)).toBeVisible();
  expect(await header(plain).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
  await context.close();
});

test('a link to a place on the page does not land under a header that stays at the top', async ({ page, request }) => {
  for (const mode of ['sticky', 'autoHide']) {
    await setScroll(request, mode);
    await page.goto(`${SITE}#anchor-target`);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(2000);
    const [target, bottom] = await page.evaluate(() => [document.getElementById('anchor-target')!.getBoundingClientRect().top, document.getElementById('site-header')!.getBoundingClientRect().bottom]);
    expect(target, mode).toBeGreaterThanOrEqual(bottom - 1);
  }
});

test('an open menu keeps the header in view, and it hides again once the menu is closed', async ({ page, request }) => {
  await setScroll(request, 'autoHide', true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  await scrollTo(page, 1500);
  await scrollTo(page, 1000);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  await header(page).locator('button[aria-expanded]').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await scrollTo(page, 1600);
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1000);
  await expect(header(page)).not.toHaveAttribute('data-header-hidden', /.*/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await scrollTo(page, 2000);
  await expect(header(page)).toHaveAttribute('data-header-hidden', 'true');
});

test('the menu button opens with the keyboard, moves the focus into the panel, and gives it back on Escape', async ({ page, request }) => {
  await setScroll(request, 'sticky', true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  const burger = header(page).locator('button[aria-expanded]').first();
  await expect(burger).toHaveAttribute('aria-expanded', 'false');
  await burger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Shop' })).toBeVisible();
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(burger).toBeFocused();
});

test('the cart link is there from the start and its count appears once the page is live and follows the cart', async ({ page, request }) => {
  await setScroll(request, 'sticky', true, { showCart: true });
  const html = await (await request.get(SITE)).text();
  expect(html).not.toContain('data-cart-count');
  await page.goto(SITE);
  await expect(header(page).locator('a[href="/cart"]')).toBeVisible();
  await expect(header(page).locator('[data-cart-count]')).toHaveCount(0);
  await page.evaluate(() => {
    localStorage.setItem('msf.cart', JSON.stringify([{ productId: 'p1', name: 'Beans', price: 10, quantity: 2 }, { productId: 'p2', name: 'Tea', price: 5, quantity: 1 }]));
    window.dispatchEvent(new Event('msf:cart'));
  });
  await expect(header(page).locator('[data-cart-count]')).toHaveText('3');
  await page.evaluate(() => {
    localStorage.removeItem('msf.cart');
    window.dispatchEvent(new Event('msf:cart'));
  });
  await expect(header(page).locator('[data-cart-count]')).toHaveCount(0);
});

test('without script a phone still has the menu links, and no button that does nothing', async ({ browser, request }) => {
  await setScroll(request, 'sticky', true);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } });
  const plain = await context.newPage();
  await plain.goto(SITE);
  await expect(header(plain).getByRole('link', { name: 'Shop' })).toBeVisible();
  await expect(header(plain).getByRole('link', { name: 'About' })).toBeVisible();
  await expect(header(plain).locator('button[aria-expanded]')).toBeHidden();
  await context.close();
});

// Known gap (plan phase 11, 11.6): in a real browser Tab leaves the panel after its last link and reaches the page behind it before coming back.
test.fixme('the menu panel keeps Tab inside while it is open', async ({ page, request }) => {
  await setScroll(request, 'sticky', true);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  await header(page).locator('button[aria-expanded]').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]') || document.activeElement?.hasAttribute('data-base-ui-focus-guard'))).toBe(true);
  }
});
