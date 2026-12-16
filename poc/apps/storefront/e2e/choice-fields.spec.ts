import { expect, test, type Locator } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'choice-fields.localhost:3100';
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });
let storeId = '';

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Choice fields', subdomain: 'choice-fields', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const form = {
    type: 'Form',
    props: {
      id: 'choice-form',
      displayName: 'Choice form',
      children: [
        { type: 'Checkbox', props: { id: 'agree-box', name: 'agree', label: 'I agree', required: true, linkLabel: 'Terms', href: '/terms' } },
        { type: 'Switcher', props: { id: 'size-sw', name: 'size', label: 'Size', options: ['S', 'M', 'L'], appearance: 'buttons' } },
        { type: 'Switcher', props: { id: 'color-sw', name: 'color', label: 'Colour', options: ['Red', 'Green', 'Blue'], appearance: 'radio', direction: 'column', required: true } },
        { type: 'Button', props: { id: 'choice-send', label: 'Send', action: 'submit' } },
      ],
    },
  };
  const saved = await request.put(url, { headers: await auth(), data: { data: { content: [form, ...draft.data.content], root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
});

const size = async (locator: Locator) => {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { width: box!.width, height: box!.height };
};

const MEASURED = (page: import('@playwright/test').Page, live: boolean) => ({
  wrappers: ['#agree-box', '#size-sw', '#color-sw'].map((selector) => page.locator(selector)),
  checkbox: live ? page.locator('[role="checkbox"]') : page.locator('input[name="agree"]'),
  options: page.locator('#size-sw label, #color-sw label'),
});

test('the swap to Base UI keeps the size of every choice field to within a pixel', async ({ browser }) => {
  const native = await browser.newContext({ javaScriptEnabled: false });
  const before = await native.newPage();
  await before.goto(`http://${HOST}/`);
  await expect(before.locator('input[name="agree"]')).toBeVisible();
  const was = MEASURED(before, false);
  const sizesBefore = {
    wrappers: await Promise.all(was.wrappers.map(size)),
    checkbox: await size(was.checkbox),
    options: await Promise.all((await was.options.all()).map(size)),
  };
  await native.close();

  const page = await browser.newPage();
  await page.goto(`http://${HOST}/`);
  await expect(page.locator('[role="checkbox"]')).toBeVisible();
  const now = MEASURED(page, true);
  const sizesAfter = {
    wrappers: await Promise.all(now.wrappers.map(size)),
    checkbox: await size(now.checkbox),
    options: await Promise.all((await now.options.all()).map(size)),
  };
  const close = (a: { width: number; height: number }, b: { width: number; height: number }) => {
    expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(a.height - b.height)).toBeLessThanOrEqual(1);
  };
  sizesBefore.wrappers.forEach((s, i) => close(s, sizesAfter.wrappers[i]!));
  close(sizesBefore.checkbox, sizesAfter.checkbox);
  expect(sizesBefore.options).toHaveLength(6);
  expect(sizesAfter.options).toHaveLength(6);
  expect(sizesBefore.checkbox.width).toBeGreaterThan(8);
  sizesBefore.options.forEach((s, i) => close(s, sizesAfter.options[i]!));
  await page.close();
});

test('a required checkbox blocks the form and takes focus, and the choices arrive after the keyboard', async ({ page, request }) => {
  await page.goto(`http://${HOST}/`);
  const box = page.locator('[role="checkbox"]');
  await expect(box).toBeVisible();
  await expect(page.locator('[role="checkbox"][name], [role="radio"][name]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('checkbox');
  const stored = async () => (await (await request.get(`${ORIGIN}/api/stores/${storeId}/forms`, { headers: await auth() })).json()).items as { content: Record<string, unknown> }[];
  expect(await stored()).toHaveLength(0);

  await page.keyboard.press('Space');
  await expect(box).toHaveAttribute('aria-checked', 'true');
  await page.getByText('I agree').click();
  await expect(box).toHaveAttribute('aria-checked', 'false');
  await page.getByText('I agree').click();
  await expect(box).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');

  const colours = page.locator('#color-sw [role="radio"]');
  await expect(colours.nth(0)).toHaveAttribute('aria-checked', 'true');
  await colours.nth(0).focus();
  await page.keyboard.press('ArrowDown');
  await expect(colours.nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(colours.nth(1)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect.poll(() => page.evaluate(() => document.activeElement?.getAttribute('role'))).not.toBe('radio');

  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => (await stored())[0]?.content).toEqual(expect.objectContaining({ agree: expect.anything(), color: 'Green' }));
  expect(Object.keys((await stored())[0]!.content)).not.toContain('size');
});
