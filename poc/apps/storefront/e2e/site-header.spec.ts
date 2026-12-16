import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'scroll-header.localhost:3100';
const SITE = `http://${HOST}`;
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });

let storeId = '';

async function setScroll(request: APIRequestContext, headerScroll: string | undefined, ready = false) {
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const content = draft.data.content
    .filter((node: { props: { id: string } }) => node.props.id !== 'tall' && node.props.id !== 'anchor-target')
    .map((node: { props: { id: string } }) => {
      if (node.props.id !== 'site-header') return node;
      const { headerScroll: _old, ...props } = node.props as Record<string, unknown>;
      return { ...node, props: { ...props, ...(headerScroll ? { headerScroll } : {}), ...(ready ? { children: [{ type: 'SiteHeader', props: { id: 'ready-header', items: [{ label: 'Shop', href: '/catalog' }, { label: 'About', href: '/about' }] } }] } : {}) } };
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
