import { expect, test, type Page } from '@playwright/test';

const BENCH = 'http://localhost:3103';

async function exerciseWidgets(page: Page) {
  await page.getByRole('button', { name: 'Open modal' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delivery details' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Lviv' }).click();
  await expect(page.getByRole('combobox', { name: 'City' })).toContainText('Lviv');

  await page.getByRole('tab', { name: 'Shipping' }).click();
  await expect(page.getByRole('tab', { name: 'Shipping' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('Shipping panel')).toBeVisible();
  await expect(page.getByText('Overview panel')).toBeHidden();

  const item = page.getByRole('button', { name: 'Question 3' });
  await expect(item).toHaveAttribute('aria-expanded', 'false');
  await item.click();
  await expect(item).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Answer 3')).toBeVisible();
}

for (const impl of ['base-ui', 'mui']) {
  test.describe(impl, () => {
    test('opening the modal, choosing a select option, switching a tab and expanding an accordion item all work', async ({ page }) => {
      await page.goto(`${BENCH}/bench/${impl}`);
      await exerciseWidgets(page);
    });
  });
}

test('bench pages are 404 unless POC_BENCH is set', async ({ request }) => {
  for (const impl of ['mui', 'base-ui']) {
    expect((await request.get(`/bench/${impl}`)).status()).toBe(404);
  }
});
