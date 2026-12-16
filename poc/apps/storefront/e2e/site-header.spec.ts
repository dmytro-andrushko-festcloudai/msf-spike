import { expect, test, type APIRequestContext } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'scroll-header.localhost:3100';
const SITE = `http://${HOST}`;
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });

let storeId = '';

async function setScroll(request: APIRequestContext, headerScroll: string | undefined) {
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const content = draft.data.content
    .filter((node: { props: { id: string } }) => node.props.id !== 'tall')
    .map((node: { props: { id: string } }) => {
      if (node.props.id !== 'site-header') return node;
      const { headerScroll: _old, ...props } = node.props as Record<string, unknown>;
      return { ...node, props: { ...props, ...(headerScroll ? { headerScroll } : {}) } };
    });
  content.push({ type: 'Stack', props: { id: 'tall', minHeight: '3000px', children: [] } });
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
