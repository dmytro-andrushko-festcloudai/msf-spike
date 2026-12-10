import { expect, test } from '@playwright/test';
import { openEditor, type EditorHandle } from './support/canvas-fixture';

async function dragFromDrawer(editor: EditorHandle, type: string) {
  const item = editor.ui.locator(`[data-testid="drawer-item:${type}"]`).first();
  const from = (await item.boundingBox())!;
  const to = (await editor.canvas.locator('[data-puck-dropzone]').first().boundingBox())!;
  const { page } = editor;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 40, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2 - 5, to.y + 60, { steps: 30 });
  await page.waitForTimeout(300);
  await page.mouse.move(to.x + to.width / 2, to.y + 64, { steps: 10 });
  await page.waitForTimeout(300);
  await page.mouse.up();
}

test('a section inserted from the drawer: fill works, and a mobile padding shows only at the mobile viewport', async ({ page }) => {
  const editor = await openEditor(page, 'prim-editor', []);
  await editor.ui.locator('[class*="Nav-list"] > li:visible', { hasText: 'Sections' }).click();
  await dragFromDrawer(editor, 'HeroSection');

  const hero = editor.canvas.locator('section[data-puck-component]').first();
  await expect(hero).toBeVisible();
  const padTop = () => hero.evaluate((e) => getComputedStyle(e).paddingTop);
  const width = (selector: string) => hero.locator(selector).first().evaluate((e) => e.getBoundingClientRect().width);

  // fill: the inner Stack and its headline take the whole content width of the section.
  const heroWidth = await hero.evaluate((e) => e.getBoundingClientRect().width);
  const side = await hero.evaluate((e) => parseFloat(getComputedStyle(e).paddingLeft));
  expect(Math.abs((await width('> [data-puck-component]')) - (heroWidth - 2 * side))).toBeLessThanOrEqual(1);
  expect(Math.abs((await width('h1')) - (heroWidth - 2 * side))).toBeLessThanOrEqual(1);

  expect(await padTop()).toBe('96px');
  await hero.click({ position: { x: 4, y: 4 } });
  await editor.ui.getByTestId('device:mobile').click();
  await expect(editor.ui.getByTestId('device:mobile')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => editor.canvas.locator('body').evaluate(() => innerWidth)).toBe(390);

  const padding = editor.ui.locator('[data-field="padding"] input:visible');
  await padding.fill('8px');
  await expect.poll(padTop).toBe('8px');

  await editor.ui.getByTestId('device:tablet').click();
  await expect.poll(() => editor.canvas.locator('body').evaluate(() => innerWidth)).toBe(768);
  expect(await padTop()).toBe('96px');
  await editor.ui.getByTestId('device:desktop').click();
  await expect.poll(padTop).toBe('96px');

  // Back on mobile the field shows the value that was set there, and a bad value is refused with its message.
  await editor.ui.getByTestId('device:mobile').click();
  await expect(padding).toHaveValue('8px');
  await padding.fill('12');
  await expect(editor.ui.locator('[data-field="padding"] [role="alert"]')).toContainText('Spacing');
  expect(await padTop()).toBe('8px');
});

test('the style panel shows every customCss issue live, refuses a bad colour, and the device switch survives edits', async ({ page }) => {
  const editor = await openEditor(page, 'prim-editor-fields', [
    // The padding leaves a corner of the Stack itself to click, so the Stack and not its Text is selected.
    { type: 'Stack', props: { id: 'box', padding: '16px', children: [{ type: 'Text', props: { id: 'label', text: 'hello' } }] } },
  ]);
  const box = editor.canvas.locator('[data-puck-component="box"]');
  await box.click({ position: { x: 4, y: 4 } });
  const switchButton = await editor.ui.getByTestId('device:desktop').elementHandle();

  await editor.ui.locator('summary:visible', { hasText: 'Advanced' }).click();
  const css = editor.ui.locator('[data-field="customCss"] textarea:visible');
  await css.fill('color:red;&:hover{width:url(x)};height:1px');
  const issues = editor.ui.locator('ul[data-css-issues]:visible li');
  await expect(issues.first()).toContainText('url(');
  await css.fill('color: red');
  await expect(editor.ui.locator('ul[data-css-issues]:visible')).toHaveCount(0);

  const bg = editor.ui.locator('[data-field="bgColor"] input:visible');
  await bg.fill('#ff0000');
  await expect(box).toHaveCSS('background-color', 'rgb(255, 0, 0)');
  await bg.fill('red');
  await expect(editor.ui.locator('[data-field="bgColor"] [role="alert"]')).toContainText('Colour');
  await expect(box).toHaveCSS('background-color', 'rgb(255, 0, 0)');

  expect(await switchButton!.evaluate((e) => e.isConnected)).toBe(true);
});

test('a refused value reverts on blur, typing makes one undo step, and radios show their default and can be reset', async ({ page }) => {
  const editor = await openEditor(page, 'prim-editor-history', [
    { type: 'Stack', props: { id: 'box', padding: '16px', children: [{ type: 'Text', props: { id: 'label', text: 'hello' } }] } },
  ]);
  const box = editor.canvas.locator('[data-puck-component="box"]');
  const padTop = () => box.evaluate((e) => getComputedStyle(e).paddingTop);
  await box.click({ position: { x: 4, y: 4 } });

  const padding = editor.ui.locator('[data-field="padding"] input:visible');
  await padding.fill('12');
  await expect(editor.ui.locator('[data-field="padding"] [role="alert"]')).toBeVisible();
  await padding.blur();
  await expect(padding).toHaveValue('16px');
  await expect(editor.ui.locator('[data-field="padding"] [role="alert"]')).toHaveCount(0);

  await padding.click();
  await page.keyboard.press('ControlOrMeta+a');
  await padding.pressSequentially('4px 8px', { delay: 20 });
  await expect.poll(padTop).toBe('4px');
  await padding.blur();
  await editor.ui.getByTitle('undo', { exact: true }).click();
  await expect.poll(padTop).toBe('16px');
  await box.click({ position: { x: 4, y: 4 } });

  const hug = editor.ui.locator('[data-field="widthMode"] input[value*="hug"]');
  await expect(hug.first()).toBeChecked();
  await editor.ui.locator('[data-field="widthMode"] label:visible', { hasText: 'fill' }).click();
  await editor.ui.locator('[data-reset="widthMode"]:visible').click();
  await expect(editor.ui.locator('[data-reset="widthMode"]:visible')).toHaveCount(0);
  await expect(hug.first()).toBeChecked();
});
