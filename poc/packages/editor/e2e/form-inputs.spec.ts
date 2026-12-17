import { expect, test } from '@playwright/test';
import { choose, openEditor, type TreeNode } from './support/fixture';

const node = (type: string, props: Record<string, unknown>): TreeNode => ({ type, props: props as TreeNode['props'] });

const TREE: TreeNode[] = [node('Stack', { id: 'box', children: [node('Input', { id: 'field', name: 'qty', label: 'Quantity' })] })];

test.describe('Input field in the panel', () => {
  test('shows the settings that fit the kind of field, and keeps the field name under Advanced', async ({ page }) => {
    const open = await openEditor(page, TREE);
    await open.canvas.locator('[data-puck-component="field"]').click();
    const general = page.locator('[data-style-group="properties"]');
    await expect(general.locator('[data-field="multiline"]')).toBeVisible();
    for (const key of ['rows', 'min', 'max', 'step', 'stepper', 'name']) await expect(general.locator(`[data-field="${key}"]`)).toHaveCount(0);

    await choose(general.locator('[data-field="type"]'), 'Number');
    for (const key of ['min', 'max', 'step', 'stepper']) await expect(general.locator(`[data-field="${key}"]`)).toBeVisible();
    await expect(general.locator('[data-field="multiline"]')).toHaveCount(0);
    await expect(open.canvas.locator('input[type="number"]')).toHaveCount(1);

    await choose(general.locator('[data-field="type"]'), 'Text');
    await general.locator('[data-field="multiline"]').getByRole('switch').click();
    await expect(general.locator('[data-field="rows"]')).toBeVisible();
    await expect(open.canvas.locator('textarea')).toHaveCount(1);

    await page.getByRole('tab', { name: 'Styles' }).click();
    await page.getByRole('button', { name: 'Advanced' }).click();
    await expect(page.locator('[data-style-group="extra"] [data-field="name"]')).toBeVisible();
  });
});

const SELECT_TREE: TreeNode[] = [
  node('Stack', { id: 'box', children: [node('Select', { id: 'pick', name: 'size', label: 'Size', options: ['Small', 'Large'] })] }),
];

test.describe('Select field in the panel', () => {
  test('edits the options and explains a duplicate next to the list', async ({ page }) => {
    const open = await openEditor(page, SELECT_TREE);
    await open.canvas.locator('[data-puck-component="pick"]').click();
    const list = page.locator('[data-style-group="properties"] [data-option-list]');
    await expect(list.getByRole('textbox')).toHaveCount(2);

    await list.getByRole('button', { name: 'Add option' }).click();
    await list.getByRole('textbox').nth(2).fill('Medium');
    await expect(open.canvas.locator('select option')).toHaveText(['Small', 'Large', 'Medium']);

    await list.getByRole('button', { name: 'Move option up' }).nth(2).click();
    await expect(open.canvas.locator('select option')).toHaveText(['Small', 'Medium', 'Large']);

    await list.getByRole('textbox').nth(1).fill('Small');
    await expect(list.getByRole('alert')).toHaveText('Each option must be different');
  });
});

const CHECKBOX_TREE: TreeNode[] = [node('Stack', { id: 'box', children: [node('Checkbox', { id: 'tick', name: 'terms', label: 'I accept the' })] })];

test.describe('Checkbox field in the panel', () => {
  test('adds a link after the text and refuses an unsafe address', async ({ page }) => {
    const open = await openEditor(page, CHECKBOX_TREE);
    await open.canvas.locator('[data-puck-component="tick"]').click();
    const general = page.locator('[data-style-group="properties"]');
    await expect(open.canvas.locator('a')).toHaveCount(0);

    await general.locator('[data-field="linkLabel"] :is(input, textarea)').fill('terms and conditions');
    await general.locator('[data-field="href"] :is(input, textarea)').fill('javascript:alert(1)');
    await expect(open.canvas.locator('a')).toHaveCount(0);
    await expect(general.locator('[data-field="href"]').getByRole('alert')).toBeVisible();

    await general.locator('[data-field="href"] :is(input, textarea)').fill('/terms');
    await expect(open.canvas.locator('a[href="/terms"]')).toHaveText('terms and conditions');
  });
});

const SWITCHER_TREE: TreeNode[] = [
  node('Stack', { id: 'box', children: [node('Switcher', { id: 'sw', name: 'size', label: 'Size', options: ['S', 'M', 'L'] })] }),
];

test.describe('Switcher field in the panel', () => {
  test('picks a start option from the options, switches the look and stops at eight options', async ({ page }) => {
    const open = await openEditor(page, SWITCHER_TREE);
    await open.canvas.locator('[data-puck-component="sw"]').click();
    const general = page.locator('[data-style-group="properties"]');
    await expect(open.canvas.locator('input[type="radio"]')).toHaveCount(3);

    await general.locator('[data-field="defaultValue"] select').selectOption('M');
    await expect(open.canvas.locator('input[type="radio"]:checked')).toHaveAttribute('value', 'M');

    const list = general.locator('[data-option-list]');
    await list.getByRole('textbox').nth(1).fill('Medium');
    await expect(general.locator('[data-field="defaultValue"] select')).toHaveValue('');

    for (let i = 0; i < 5; i++) {
      await list.getByRole('button', { name: 'Add option' }).click();
      await list.getByRole('textbox').last().fill(`Extra ${i}`);
    }
    await expect(open.canvas.locator('input[type="radio"]')).toHaveCount(8);
    await expect(list.getByRole('button', { name: 'Add option' })).toHaveCount(0);

    await choose(general.locator('[data-field="appearance"]'), 'Radio buttons');
    await expect(open.canvas.locator('input[type="radio"]').first()).toBeVisible();
  });
});


const FORM_TREE: TreeNode[] = [
  node('Form', {
    id: 'contact',
    displayName: 'Contact form',
    children: [node('Input', { id: 'phone', name: 'field', label: 'Field' }), node('Button', { id: 'send', label: 'Send', action: 'submit' })],
  }),
];

test.describe('Form block', () => {
  test('asks for the form name first and says that nothing is sent from the editor', async ({ page }) => {
    const open = await openEditor(page, FORM_TREE);
    await open.canvas.locator('[data-puck-component="contact"]').click();
    const general = page.locator('[data-style-group="properties"]');
    await expect(general.locator('[data-field]').first()).toHaveAttribute('data-field', 'displayName');
    await expect(general.locator('[data-field="successMessage"]')).toBeVisible();
    const note = await open.canvas.locator('[data-form]').evaluate((el) => getComputedStyle(el, '::after').content);
    expect(note).toContain('only on the published site');
    await expect(open.canvas.locator('form')).toHaveCount(0);
  });

  test('names a field after its label, so nobody types a technical name', async ({ page }) => {
    const open = await openEditor(page, FORM_TREE);
    await open.canvas.locator('[data-puck-component="phone"]').click();
    const label = page.locator('[data-style-group="properties"] [data-field="label"] input');
    await label.fill('Your phone');
    await label.blur();
    await page.getByRole('tab', { name: 'Styles' }).click();
    await page.getByRole('button', { name: 'Advanced' }).click();
    await expect(page.locator('[data-style-group="extra"] [data-field="name"] input')).toHaveValue('your_phone');
  });
});

test.describe('Form name in the panel', () => {
  test('is asked for on the selected Contact form section and renames the form inside it', async ({ page }) => {
    const open = await openEditor(page, [
      node('ContactSection', { id: 'contact', as: 'section', children: [node('Form', { id: 'form', displayName: 'Contact form', children: [node('Input', { id: 'f1', name: 'name', label: 'Name' })] })] }),
    ]);
    await open.canvas.locator('[data-puck-component="contact"]').click({ position: { x: 3, y: 3 } });
    const field = page.locator('[data-style-group="properties"] [data-field="formName"]');
    await expect(field.getByRole('textbox')).toHaveValue('Contact form');
    await expect(page.locator('[data-field-hint="formName"]')).toHaveText('Shown in the list of answers so you can tell your forms apart');
    await field.getByRole('textbox').fill('Sales questions');
    await expect(open.canvas.locator('[data-form]')).toHaveAttribute('data-form', 'Sales questions');
  });
});
