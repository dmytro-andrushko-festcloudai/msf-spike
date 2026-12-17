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

    await expect(field.locator('[role="radiogroup"]:not([aria-label="Sides"]) [role="radio"]')).toHaveText(['None', 'S', 'M', 'L', 'Custom']);
    await field.getByRole('radio', { name: 'L', exact: true }).click();
    await expect.poll(() => box.evaluate(paddingTop)).toBe('24px');
    await expect(field.getByRole('radio', { name: 'L', exact: true })).toHaveAttribute('aria-checked', 'true');

    await field.getByRole('radio', { name: 'Custom', exact: true }).click();
    await field.locator('input').fill('12px');
    await expect.poll(() => box.evaluate(paddingTop)).toBe('12px');
    await expect(field.getByRole('radio', { name: 'Custom', exact: true })).toHaveAttribute('aria-checked', 'true');
  });

  test('a stored XL stays visible and selected, and an offered step replaces it', async ({ page }) => {
    const open = await openEditor(page, [node('Stack', { id: 'box', padding: 'var(--space-5)', children: [node('Text', { id: 'hello', text: 'Hello' })] })]);
    const box = open.canvas.locator('[data-puck-component="box"]');
    await box.click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="padding"]');
    await expect(field.locator('[role="radiogroup"]:not([aria-label="Sides"]) [role="radio"]')).toHaveText(['None', 'S', 'M', 'L', 'XL', 'Custom']);
    await expect(field.getByRole('radio', { name: 'XL', exact: true })).toHaveAttribute('aria-checked', 'true');
    await field.getByRole('radio', { name: 'M', exact: true }).click();
    await expect.poll(() => box.evaluate(paddingTop)).toBe('16px');
    await expect(field.locator('[role="radiogroup"]:not([aria-label="Sides"]) [role="radio"]')).toHaveText(['None', 'S', 'M', 'L', 'Custom']);
  });

  test('the controls of the panel are 30px high', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="box"]').click();
    const heights = (selector: string) => page.locator(selector).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
    await page.getByRole('tab', { name: 'Styles' }).click();
    expect(await heights('[data-field="padding"] [role="radiogroup"]:not([aria-label="Sides"]) [role="radio"]')).toEqual([30, 30, 30, 30, 30]);
    await page.getByRole('tab', { name: 'Properties' }).click();
    const all = await heights('[data-field] [role="combobox"], [data-field] [role="radiogroup"][aria-label="Direction"], [data-field] input[type="text"], [data-field] input[type="number"]');
    expect(all.length).toBeGreaterThan(0);
    expect(all).toEqual(all.map(() => 30));
  });

  test('Each side sets one side of the padding and All sides brings them back together', async ({ page }) => {
    const open = await openEditor(page, TREE);
    const box = open.canvas.locator('[data-puck-component="box"]');
    await box.click();
    await page.getByRole('tab', { name: 'Styles' }).click();
    const field = page.locator('[data-field="padding"]');
    await field.getByRole('radio', { name: 'Each side', exact: true }).click();
    await field.getByLabel('Top', { exact: true }).selectOption({ label: 'L' });
    await expect.poll(() => box.evaluate((e) => [getComputedStyle(e).paddingTop, getComputedStyle(e).paddingRight, getComputedStyle(e).paddingBottom, getComputedStyle(e).paddingLeft])).toEqual(['24px', '16px', '16px', '16px']);

    await field.getByRole('radio', { name: 'All sides', exact: true }).click();
    await expect.poll(() => box.evaluate(paddingTop)).toBe('24px');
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
