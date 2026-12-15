import { expect, test } from '@playwright/test';
import { openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [node('Stack', { id: 'box', padding: '16px', children: [node('Text', { id: 'hello', text: 'Hello' })] })];

const paddingTop = (e: Element) => getComputedStyle(e).paddingTop;

test.describe('ready values for spacing, corners and colours', () => {
  test('a spacing step changes the padding on the canvas, and Custom keeps any own value', async ({ page }) => {
    const open = await openEditor(page, TREE);
    const box = open.canvas.locator('[data-puck-component="box"]');
    await box.click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="padding"]');
    await expect(field.getByRole('radio', { name: 'M', exact: true })).toHaveAttribute('aria-checked', 'true');

    await field.getByRole('radio', { name: 'XL', exact: true }).click();
    await expect.poll(() => box.evaluate(paddingTop)).toBe('40px');
    await expect(field.getByRole('radio', { name: 'XL', exact: true })).toHaveAttribute('aria-checked', 'true');

    await field.getByRole('radio', { name: 'Custom', exact: true }).click();
    await field.locator('input').fill('12px');
    await expect.poll(() => box.evaluate(paddingTop)).toBe('12px');
    await expect(field.getByRole('radio', { name: 'Custom', exact: true })).toHaveAttribute('aria-checked', 'true');
  });

  test('Each side sets one side of the padding and All sides brings them back together', async ({ page }) => {
    const open = await openEditor(page, TREE);
    const box = open.canvas.locator('[data-puck-component="box"]');
    await box.click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="padding"]');
    await field.getByRole('radio', { name: 'Each side', exact: true }).click();
    await field.getByLabel('Top', { exact: true }).selectOption({ label: 'XL' });
    await expect.poll(() => box.evaluate((e) => [getComputedStyle(e).paddingTop, getComputedStyle(e).paddingRight, getComputedStyle(e).paddingBottom, getComputedStyle(e).paddingLeft])).toEqual(['40px', '16px', '16px', '16px']);

    await field.getByRole('radio', { name: 'All sides', exact: true }).click();
    await expect.poll(() => box.evaluate(paddingTop)).toBe('40px');
    await expect(field.getByLabel('Top', { exact: true })).toHaveCount(0);
  });

  test('a theme colour fills the container, and no technical text shows in the panel', async ({ page }) => {
    const open = await openEditor(page, TREE);
    const box = open.canvas.locator('[data-puck-component="box"]');
    await box.click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="bgColor"]');
    await field.getByRole('radio', { name: 'Primary', exact: true }).click();
    await expect.poll(() => box.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
    await expect(field.getByRole('radio', { name: 'Primary', exact: true })).toHaveAttribute('aria-checked', 'true');
    await expect(field).not.toContainText(/var\(|--color/);
  });

  test('a corner size is offered with the names None to Full', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="box"]').click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="borderRadius"]');
    await field.getByRole('radio', { name: 'Large', exact: true }).click();
    await expect.poll(() => open.canvas.locator('[data-puck-component="box"]').evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe('16px');
  });
});
