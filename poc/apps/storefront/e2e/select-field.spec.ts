import { expect, test, type Locator, type Page } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'select-field.localhost:3100';
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });
let storeId = '';

const MANY = Array.from({ length: 50 }, (_, i) => `Option number ${i + 1}`);
const LONG = `Averylongoptionwithoutanyspaces${'x'.repeat(40)}`;

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Select field', subdomain: 'select-field', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const form = {
    type: 'Form',
    props: {
      id: 'select-form',
      displayName: 'Select form',
      children: [
        { type: 'Select', props: { id: 'size-sel', name: 'size', label: 'Size', options: ['Small', 'Medium', 'Large'], placeholder: 'Choose a size', required: true } },
        { type: 'Select', props: { id: 'many-sel', name: 'many', label: 'Many', options: MANY } },
        { type: 'Select', props: { id: 'odd-sel', name: 'odd', label: 'Odd', options: ['__proto__', 'constructor', LONG, 'Plain'], placeholder: 'Pick one' } },
        { type: 'Button', props: { id: 'select-send', label: 'Send', action: 'submit' } },
      ],
    },
  };
  const opener = { type: 'Button', props: { id: 'pick-opener', label: 'Open picker', action: 'invoke', target: 'pick-modal', method: 'open' } };
  const modal = {
    type: 'Modal',
    props: { id: 'pick-modal', label: 'Picker', size: 'sm', children: [{ type: 'Select', props: { id: 'inner-sel', name: 'inner', label: 'Inner', options: ['One', 'Two', 'Three'] } }] },
  };
  const saved = await request.put(url, { headers: await auth(), data: { data: { content: [opener, modal, form, ...draft.data.content], root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
});

const box = async (locator: Locator) => {
  const b = await locator.boundingBox();
  expect(b).not.toBeNull();
  return b!;
};
const trigger = (page: Page, name: string) => page.getByRole('combobox', { name });
const listbox = (page: Page) => page.locator('#msf-portal [role="listbox"]');
const stored = async (request: import('@playwright/test').APIRequestContext) => (await (await request.get(`${ORIGIN}/api/stores/${storeId}/forms`, { headers: await auth() })).json()).items as { content: Record<string, unknown> }[];

test('the swap to Base UI keeps the size of the field and of its drop-down to within a pixel', async ({ browser }) => {
  const native = await browser.newContext({ javaScriptEnabled: false });
  const before = await native.newPage();
  await before.goto(`http://${HOST}/`);
  const was = { field: await box(before.locator('#size-sel')), control: await box(before.locator('#size-sel select')), many: await box(before.locator('#many-sel select')) };
  await native.close();

  const page = await browser.newPage();
  await page.goto(`http://${HOST}/`);
  await expect(trigger(page, 'Size')).toBeVisible();
  const now = { field: await box(page.locator('#size-sel')), control: await box(trigger(page, 'Size')), many: await box(trigger(page, 'Many')) };
  for (const key of ['field', 'control', 'many'] as const) {
    expect(Math.abs(was[key].width - now[key].width), `${key} width`).toBeLessThanOrEqual(1);
    expect(Math.abs(was[key].height - now[key].height), `${key} height`).toBeLessThanOrEqual(1);
  }
  await page.close();
});

test('without script the drop-down is native, takes a choice, and has the name', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`http://${HOST}/`);
  await expect(page.locator('select[name="size"]')).toHaveCount(1);
  await expect(page.locator('select[name="size"] option[disabled]')).toHaveText('Choose a size');
  await page.locator('select[name="size"]').selectOption('Large');
  await expect(page.locator('select[name="size"]')).toHaveValue('Large');
  await context.close();
});

test('a required drop-down blocks the form with focus on the visible button, and the keyboard drives the list', async ({ page, request }) => {
  await page.goto(`http://${HOST}/`);
  const size = trigger(page, 'Size');
  await expect(size).toBeVisible();
  await expect(page.locator('[role="combobox"][name]')).toHaveCount(0);
  await expect(page.locator('input[name="size"]')).toHaveCount(1);

  await page.getByRole('button', { name: 'Send' }).click();
  await expect(size).toBeFocused();
  expect(await stored(request)).toHaveLength(0);

  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Small' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(listbox(page)).toBeHidden();
  await expect(size).toBeFocused();

  await page.keyboard.press('Space');
  await expect(page.getByRole('option', { name: 'Small' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(size).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Small' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Medium' })).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.getByRole('option', { name: 'Small' })).toBeFocused();
  await page.keyboard.type('l');
  await expect(page.getByRole('option', { name: 'Large' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(listbox(page)).toBeHidden();
  await expect(size).toBeFocused();
  await expect(size).toHaveText('Large');

  await page.keyboard.press('Enter');
  await expect(page.getByRole('option', { name: 'Large' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(listbox(page)).toBeHidden();
  await expect(size).toBeFocused();
  await expect(size).toHaveText('Large');

  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => (await stored(request)).map((item) => item.content)).toContainEqual(expect.objectContaining({ size: 'Large' }));
});

test('prototype-like and very long options are drawn as text and send what was picked (the server refuses duplicates and empty ones)', async ({ page, request }) => {
  await page.goto(`http://${HOST}/`);
  const odd = trigger(page, 'Odd');
  await odd.click();
  const options = page.locator('#msf-portal [role="option"]');
  await expect(options).toHaveCount(4);
  await expect(options.nth(0)).toHaveText('__proto__');
  const view = page.viewportSize()!;
  const popup = await box(page.locator('#msf-portal [role="listbox"]').locator('xpath=ancestor::*[contains(@class,"selectPopup")][1]'));
  expect(popup.x + popup.width).toBeLessThanOrEqual(view.width);
  await options.nth(0).click();
  await expect(odd).toHaveText('__proto__');
  await odd.click();
  await options.nth(2).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(trigger(page, 'Size')).toBeFocused();
  await trigger(page, 'Size').click();
  await page.getByRole('option', { name: 'Small' }).click();
  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => (await stored(request)).map((item) => item.content)).toContainEqual(expect.objectContaining({ size: 'Small', odd: LONG }));
});

test('a list of 50 scrolls and stays inside a 320 px window', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  await page.goto(`http://${HOST}/`);
  const many = trigger(page, 'Many');
  await many.scrollIntoViewIfNeeded();
  await many.click();
  const popup = page.locator('#msf-portal [class*="selectPopup"]');
  await expect(popup).toBeVisible();
  const b = await box(popup);
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x + b.width).toBeLessThanOrEqual(320);
  expect(b.y + b.height).toBeLessThanOrEqual(560);
  const scroll = await popup.evaluate((el) => ({ scrolls: el.scrollHeight > el.clientHeight, page: document.documentElement.scrollWidth <= innerWidth }));
  expect(scroll).toEqual({ scrolls: true, page: true });
  await page.keyboard.press('End');
  await expect(page.getByRole('option', { name: 'Option number 50' })).toBeInViewport();
  await page.getByRole('option', { name: 'Option number 50' }).click();
  await expect(many).toHaveText('Option number 50');
});

test('a drop-down inside a popup closes alone and the popup stays until its own Escape', async ({ page }) => {
  await page.goto(`http://${HOST}/`);
  await page.getByRole('button', { name: 'Open picker' }).click();
  const dialog = page.getByRole('dialog', { name: 'Picker' });
  await expect(dialog).toBeVisible();
  const inner = trigger(page, 'Inner');
  await inner.click();
  await expect(listbox(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(listbox(page)).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(inner).toBeFocused();

  await inner.click();
  await page.getByRole('option', { name: 'Two' }).click();
  await expect(dialog).toBeVisible();
  await expect(inner).toHaveText('Two');

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open picker' })).toBeFocused();
});
