import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const ACCORDION_TREE: TreeNode[] = [
  node('Stack', {
    id: 'box',
    children: [node('Accordion', { id: 'faq', items: [{ question: 'First?', answer: 'Yes' }, { question: 'Second?', answer: 'No' }] })],
  }),
];

test.describe('Accordion in the panel', () => {
  test('edits the questions, keeps an incomplete one as a draft and explains it', async ({ page }) => {
    const open = await openEditor(page, ACCORDION_TREE);
    await open.canvas.locator('[data-puck-component="faq"]').click();
    const list = page.locator('[data-style-group="properties"] [data-item-list]');
    await expect(open.canvas.locator('[data-msf-accordion-panel]')).toHaveCount(2);

    await list.getByRole('button', { name: 'Add question' }).click();
    await list.getByLabel('Question 3 Question').fill('Third?');
    await expect(list.getByRole('alert')).toHaveText('Write the answer');
    await expect(open.canvas.locator('[data-msf-accordion-panel]')).toHaveCount(2);

    await list.getByLabel('Question 3 Answer').fill('Maybe');
    await expect(open.canvas.locator('[data-msf-accordion-panel]')).toHaveCount(3);

    await list.getByRole('button', { name: 'Move question up' }).nth(2).click();
    await expect(open.canvas.locator('h3 > button')).toHaveText(['First?', 'Third?', 'Second?']);

    await page.locator('[data-style-group="properties"] [data-field="openItem"] :is(input, textarea)').fill('2');
    await expect(open.canvas.locator('h3 > button[aria-expanded="true"]')).toHaveText('Third?');

    const several = page.locator('[data-style-group="properties"] [data-field="allowMultiple"]').getByRole('switch');
    await several.click();
    await expect(several).toBeChecked();
    await expect(open.canvas.locator('h3 > button[aria-expanded="true"]')).toHaveText('Third?');
  });
});

const MODAL_TREE: TreeNode[] = [
  node('Stack', {
    id: 'box',
    children: [
      node('Stack', { id: 'opener', padding: '20px', children: [] }),
      node('Modal', { id: 'sub', displayName: 'Subscribe form', label: 'Subscribe', children: [node('Text', { id: 'copy', text: 'Join us' })] }),
    ],
  }),
];

test.describe('Modal in the panel', () => {
  test('shows as a visible container with its content, and a container can be set to open it by name', async ({ page }) => {
    const open = await openEditor(page, MODAL_TREE);
    await expect(open.canvas.locator('dialog')).toHaveCount(0);
    await expect(open.canvas.getByText('Popup: Subscribe')).toBeVisible();
    await expect(open.canvas.getByText('Join us')).toBeVisible();

    await open.canvas.locator('[data-puck-component="opener"]').click();
    const general = page.locator('[data-style-group="properties"]');
    await general.getByRole('combobox', { name: 'On click' }).click();
    await page.getByRole('listbox').getByRole('option', { name: 'Open a popup', exact: true }).click();
    await general.getByRole('combobox', { name: 'Popup' }).click();
    await page.getByRole('listbox').getByRole('option', { name: /Subscribe/ }).click();
    await expect(general.getByRole('combobox', { name: 'Popup' })).toHaveText(/Subscribe/);
  });

  test('offers to open a popup only once the page has one', async ({ page }) => {
    const open = await openEditor(page, [node('Stack', { id: 'box', children: [node('Stack', { id: 'opener', padding: '20px', children: [] })] })]);
    await open.canvas.locator('[data-puck-component="opener"]').click();
    await page.locator('[data-style-group="properties"]').getByRole('combobox', { name: 'On click' }).click();
    const option = page.getByRole('listbox').getByRole('option', { name: 'Open a popup', exact: true });
    await expect(option).toHaveAttribute('aria-disabled', 'true');
    await expect(option).toHaveAttribute('title', 'Add a popup to this page first');
  });
});

test.describe('Carousel in the panel', () => {
  test('shows all its slides as blocks on the canvas, and edits how many are on screen', async ({ page }) => {
    const slide = (id: string, text: string) => node('Stack', { id, padding: '20px', children: [node('Text', { id: `${id}-t`, text })] });
    const open = await openEditor(page, [node('Carousel', { id: 'car', slidesPerView: 3, children: [slide('s1', 'One'), slide('s2', 'Two'), slide('s3', 'Three'), slide('s4', 'Four')] })]);
    for (const word of ['One', 'Two', 'Three', 'Four']) await expect(open.canvas.getByText(word, { exact: true })).toBeVisible();
    await expect(open.canvas.locator('[data-carousel-track]')).toHaveCount(0);

    await open.canvas.locator('[data-puck-component="car"]').first().click();
    const general = page.locator('[data-style-group="properties"]');
    for (const key of ['slidesPerView', 'arrows', 'dots']) await expect(general.locator(`[data-field="${key}"]`)).toBeVisible();
    await general.locator('[data-field="slidesPerView"] :is(input, textarea)').fill('2');
    await expect(general.locator('[data-field="slidesPerView"] :is(input, textarea)')).toHaveValue('2');
    await general.locator('[data-field="slidesPerView"] :is(input, textarea)').fill('9');
    await expect(general.locator('[data-field="slidesPerView"]').getByRole('alert')).toBeVisible();
  });
});


test.describe('List in the panel', () => {
  test('edits the items and the page size, and says how often the template repeats', async ({ page }) => {
    const open = await openEditor(page, [node('List', { id: 'lst', items: [{ title: 'First' }, { title: 'Second' }], pageSize: 6, children: [node('Text', { id: 'lst-t', text: 'Template text' })] })]);
    await expect(open.canvas.getByText('Template, repeated for each of 2 items')).toBeVisible();
    await expect(open.canvas.getByText('Template text', { exact: true })).toHaveCount(1);

    await open.canvas.locator('[data-puck-component="lst"]').first().click({ position: { x: 2, y: 2 } });
    const list = page.locator('[data-style-group="properties"] [data-item-list]');
    await list.getByRole('button', { name: 'Add item' }).click();
    await list.getByLabel('Item 3 Title').fill('Third');
    await expect(open.canvas.getByText('Template, repeated for each of 3 items')).toBeVisible();

    await list.getByLabel('Item 3 Link').fill('javascript:alert(1)');
    await expect(list.getByRole('alert')).toBeVisible();
    await expect(open.canvas.getByText('Template, repeated for each of 3 items')).toBeVisible();
    await list.getByLabel('Item 3 Link').fill('/about');

    const general = page.locator('[data-style-group="properties"]');
    for (const key of ['pageSize', 'pagination', 'emptyText']) await expect(general.locator(`[data-field="${key}"]`)).toBeVisible();
    await general.locator('[data-field="pageSize"] :is(input, textarea)').fill('99');
    await expect(general.locator('[data-field="pageSize"]').getByRole('alert')).toBeVisible();
  });
});

test.describe('Products in the panel', () => {
  test('shows its switches by name and explains a page size out of range', async ({ page }) => {
    const open = await openEditor(page, [node('ProductList', { id: 'prod', search: true, sort: true, pageSize: 12, columns: 4 })]);
    await expect(open.canvas.getByRole('searchbox', { name: 'Search products' })).toBeVisible();
    await expect(open.canvas.getByRole('combobox', { name: 'Sort products' })).toBeVisible();

    await open.canvas.locator('[data-puck-component="prod"]').first().click({ position: { x: 2, y: 2 } });
    const general = page.locator('[data-style-group="properties"]');
    for (const key of ['search', 'sort', 'pagination', 'loadMore', 'pageSize', 'showSummary', 'layout']) await expect(general.locator(`[data-field="${key}"]`)).toBeVisible();
    await general.locator('[data-field="pageSize"] :is(input, textarea)').fill('99');
    await expect(general.locator('[data-field="pageSize"]').getByRole('alert')).toBeVisible();
  });
});
