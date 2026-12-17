import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'wide-footer.localhost:3100';
const SITE = `http://${HOST}`;
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });

let storeId = '';

const WIDE = {
  id: 'ready-footer',
  layout: 'wide',
  columns: [
    { title: 'Shop', links: [{ label: 'Catalog', href: '/catalog' }, { label: 'Delivery', href: '/delivery' }] },
    { title: 'Company', links: [{ label: 'About', href: '/about' }, { label: 'Contact', href: '/contact' }] },
    { title: 'Help', links: [{ label: 'Returns', href: '/returns' }, { label: 'FAQ', href: '/faq' }] },
    { title: 'More', links: [{ label: 'Blog', href: '/blog' }, { label: 'Jobs', href: '/jobs' }] },
  ],
  social: [
    { icon: 'instagram', href: 'https://instagram.com/example' },
    { icon: 'tiktok', href: 'https://tiktok.com/@example' },
  ],
  copyright: '2026 Example Shop\nAll rights reserved',
  legalLinks: [
    { label: 'Public offer', href: '/offer' },
    { label: 'Privacy policy', href: '/privacy' },
  ],
  showLanguageSwitcher: false,
};

async function setFooter(request: APIRequestContext, block: Record<string, unknown>) {
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const content = draft.data.content.map((node: { props: { id: string } }) =>
    node.props.id === 'site-footer' ? { ...node, props: { ...node.props, children: [{ type: 'SiteFooter', props: block }] } } : node,
  );
  const saved = await request.put(url, { headers: await auth(), data: { data: { content, root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
}

const box = async (locator: Locator) => (await locator.first().boundingBox())!;
const footer = (page: Page) => page.locator('#site-footer');

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Wide footer', subdomain: 'wide-footer', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  expect((await request.patch(`${ORIGIN}/api/stores/${storeId}`, { headers: await auth(), data: { settings: { contact: { phone: '+380 50 377 79 14' } } } })).status()).toBe(200);
});

test('the wide footer puts the logo at the left, the columns in the middle, the contacts at the right, and the legal links under a line', async ({ page, request }) => {
  await setFooter(request, WIDE);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(SITE);
  const bar = footer(page);
  await expect(bar.locator('[data-layout="wide"]')).toBeVisible();
  const logo = await box(bar.locator('a[aria-label]').first());
  const columns = await box(bar.locator('nav:has(h2)'));
  const social = await box(bar.locator('nav:has(a[href^="https://"])'));
  const phone = await box(bar.locator('[data-footer-phone]'));
  expect(Math.abs(phone.x + phone.width - (social.x + social.width))).toBeLessThan(2);
  expect(phone.y + phone.height).toBeLessThanOrEqual(social.y + 1);
  expect(logo.x + logo.width).toBeLessThanOrEqual(columns.x);
  expect(columns.x + columns.width).toBeLessThanOrEqual(social.x + 1);
  const shop = await box(bar.getByRole('link', { name: 'Catalog', exact: true }));
  const jobs = await box(bar.getByRole('link', { name: 'Jobs', exact: true }));
  expect(jobs.x).toBeGreaterThan(shop.x);
  expect(Math.abs(jobs.y - shop.y)).toBeLessThan(60);
  const rowBottom = Math.max(logo.y + logo.height, columns.y + columns.height, social.y + social.height);

  const copyright = await box(bar.locator('[data-footer-copyright]'));
  const offer = await box(bar.getByRole('link', { name: 'Public offer', exact: true }));
  const privacy = await box(bar.getByRole('link', { name: 'Privacy policy', exact: true }));
  expect(copyright.y).toBeGreaterThanOrEqual(rowBottom);
  expect(offer.x).toBeGreaterThan(copyright.x + copyright.width);
  expect(privacy.x).toBeGreaterThan(offer.x);
  const bottom = bar.locator('[data-footer-bottom]');
  const line = await bottom.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
  expect(line).toBeGreaterThan(0);
  const bottomBox = await box(bottom);
  expect(bottomBox.y).toBeGreaterThanOrEqual(rowBottom);
  const rightEdge = await bar.locator('[data-layout="wide"]').evaluate((el) => el.getBoundingClientRect().right);
  expect(rightEdge - (privacy.x + privacy.width)).toBeLessThan(60);
  await expect(bar.locator('nav:has(a[href="/offer"])').getByRole('link')).toHaveText(['Public offer', 'Privacy policy']);
  const lines = await bar.locator('[data-footer-copyright]').evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).fontSize));
  expect(lines).toBeGreaterThan(2);
});

test('the wide footer stacks on a phone: logo, columns, contacts, the line, then the copyright and the legal links', async ({ page, request }) => {
  await setFooter(request, WIDE);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SITE);
  const bar = footer(page);
  const logo = await box(bar.locator('a[aria-label]').first());
  const catalog = await box(bar.getByRole('link', { name: 'Catalog', exact: true }));
  const about = await box(bar.getByRole('link', { name: 'About', exact: true }));
  const social = await box(bar.locator('nav:has(a[href^="https://"])'));
  const copyright = await box(bar.locator('[data-footer-copyright]'));
  const offer = await box(bar.getByRole('link', { name: 'Public offer', exact: true }));
  expect(catalog.y).toBeGreaterThan(logo.y + logo.height - 1);
  expect(about.y).toBeGreaterThan(catalog.y);
  expect(Math.abs(about.x - catalog.x)).toBeLessThan(2);
  expect(social.y).toBeGreaterThan(about.y);
  expect(copyright.y).toBeGreaterThan(social.y);
  expect(offer.y).toBeGreaterThan(copyright.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
