import { expect, test } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'number-field.localhost:3100';
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });
let storeId = '';

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Number field', subdomain: 'number-field', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const form = {
    type: 'Form',
    props: {
      id: 'qty-form',
      displayName: 'Qty form',
      children: [
        { type: 'Input', props: { id: 'plain-qty', name: 'plain', label: 'Plain', type: 'number', min: 1, max: 9 } },
        { type: 'Input', props: { id: 'step-qty', name: 'stepped', label: 'Stepped', type: 'number', min: 1, max: 9, stepper: true } },
        { type: 'Button', props: { id: 'qty-send', label: 'Send', action: 'submit' } },
      ],
    },
  };
  const saved = await request.put(url, { headers: await auth(), data: { data: { content: [form, ...draft.data.content], root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
});

test('a number field without buttons stays native and a stepper field gets buttons, and both send their value', async ({ page, request }) => {
  await page.goto(`http://${HOST}/`);
  const plain = page.locator('input[name="plain"]');
  await expect(plain).toHaveAttribute('type', 'number');
  await expect(page.getByRole('button', { name: 'Increase' })).toHaveCount(1);
  await plain.fill('4');
  await page.getByRole('button', { name: 'Increase' }).click();
  await page.getByRole('button', { name: 'Increase' }).click();
  await expect(page.locator('input[name="stepped"]')).toHaveValue('2');
  await expect(plain).toHaveAttribute('type', 'number');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => {
    const list = await (await request.get(`${ORIGIN}/api/stores/${storeId}/forms`, { headers: await auth() })).json();
    const content = list.items[0]?.content;
    return content ? [String(content.plain), String(content.stepped)] : null;
  }).toEqual(['4', '2']);
});
