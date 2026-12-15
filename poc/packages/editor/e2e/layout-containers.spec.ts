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
