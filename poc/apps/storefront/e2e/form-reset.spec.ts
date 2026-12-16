import { expect, test } from '@playwright/test';
import { signToken } from '../src/lib/auth';

const ORIGIN = 'http://localhost:3100';
const HOST = 'form-reset.localhost:3100';
const auth = async () => ({ authorization: `Bearer ${await signToken({ sub: 'user-tenant-a', tenantId: 'tenant-a', role: 'tenant' })}` });
let storeId = '';

test.beforeAll(async ({ request }) => {
  const res = await request.post(`${ORIGIN}/api/provision`, { headers: await auth(), data: { name: 'Form reset', subdomain: 'form-reset', templateId: 'tpl-business' } });
  const job = await res.json();
  expect(job.status).toBe('done');
  storeId = job.storeId;
  const url = `${ORIGIN}/api/stores/${storeId}/pages/home`;
  const draft = await (await request.get(url, { headers: await auth() })).json();
  const form = {
    type: 'Form',
    props: {
      id: 'reset-form',
      displayName: 'Reset form',
      children: [
        { type: 'Input', props: { id: 'who', name: 'who', label: 'Name', type: 'text' } },
        { type: 'Input', props: { id: 'qty', name: 'qty', label: 'Quantity', type: 'number', min: 1, max: 9, stepper: true } },
        { type: 'Switcher', props: { id: 'size', name: 'size', label: 'Size', options: ['S', 'M', 'L'], defaultValue: 'S', appearance: 'radio' } },
        { type: 'Select', props: { id: 'colour', name: 'colour', label: 'Colour', options: ['Red', 'Green'], placeholder: 'Choose a colour' } },
        { type: 'Checkbox', props: { id: 'agree', name: 'agree', label: 'I agree', required: true } },
        { type: 'Button', props: { id: 'reset-send', label: 'Send', action: 'submit' } },
      ],
    },
  };
  const saved = await request.put(url, { headers: await auth(), data: { data: { content: [form, ...draft.data.content], root: draft.data.root }, source: 'editor' } });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await request.post(`${ORIGIN}/api/stores/${storeId}/publish`, { headers: await auth(), data: {} })).status()).toBe(200);
});

test('every live field is back to its start after the form was sent', async ({ page, request }) => {
  await page.goto(`http://${HOST}/`);
  const agree = page.getByRole('checkbox', { name: 'I agree' });
  const qty = page.getByRole('textbox', { name: 'Quantity' });
  const colour = page.getByRole('combobox', { name: 'Colour' });
  const radios = page.locator('#size [role="radio"]');
  await expect(agree).toBeVisible();

  await page.getByRole('textbox', { name: 'Name' }).fill('Ann');
  await page.getByRole('button', { name: 'Increase' }).click();
  await page.getByRole('button', { name: 'Increase' }).click();
  await radios.nth(2).click();
  await colour.click();
  await page.getByRole('option', { name: 'Green' }).click();
  await agree.click();
  await expect(qty).toHaveValue('2');
  await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'true');
  await expect(colour).toHaveText('Green');
  await expect(agree).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(async () => ((await (await request.get(`${ORIGIN}/api/stores/${storeId}/forms`, { headers: await auth() })).json()).items as { content: Record<string, unknown> }[]).map((i) => i.content)).toContainEqual(expect.objectContaining({ who: 'Ann', qty: '2', size: 'L', colour: 'Green' }));

  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('');
  await expect(qty).toHaveValue('');
  await expect(radios.nth(0)).toHaveAttribute('aria-checked', 'true');
  await expect(radios.nth(2)).toHaveAttribute('aria-checked', 'false');
  await expect(colour).toHaveText('Choose a colour');
  await expect(agree).toHaveAttribute('aria-checked', 'false');
});
