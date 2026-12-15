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
    await expect(open.canvas.locator('details')).toHaveCount(2);

    await list.getByRole('button', { name: 'Add question' }).click();
    await list.getByLabel('Question 3 Question').fill('Third?');
    await expect(list.getByRole('alert')).toHaveText('Write the answer');
    await expect(open.canvas.locator('details')).toHaveCount(2);

    await list.getByLabel('Question 3 Answer').fill('Maybe');
    await expect(open.canvas.locator('details')).toHaveCount(3);

    await list.getByRole('button', { name: 'Move question up' }).nth(2).click();
    await expect(open.canvas.locator('summary')).toHaveText(['First?', 'Third?', 'Second?']);

    await page.locator('[data-style-group="properties"] [data-field="openItem"] :is(input, textarea)').fill('2');
    await expect(open.canvas.locator('details[open] summary')).toHaveText('Third?');

    await page.locator('[data-style-group="properties"] [data-field="allowMultiple"]').getByText('Yes', { exact: true }).click();
    await expect(open.canvas.locator('details[name]')).toHaveCount(0);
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
    await general.getByLabel('On click').selectOption('open');
    await general.getByLabel('Popup').selectOption('sub');
    await expect(general.getByLabel('Popup')).toHaveValue('sub');
  });

  test('offers to open a popup only once the page has one', async ({ page }) => {
    const open = await openEditor(page, [node('Stack', { id: 'box', children: [node('Stack', { id: 'opener', padding: '20px', children: [] })] })]);
    await open.canvas.locator('[data-puck-component="opener"]').click();
    const option = page.locator('[data-style-group="properties"]').getByLabel('On click').locator('option[value="open"]');
    await expect(option).toBeDisabled();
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

