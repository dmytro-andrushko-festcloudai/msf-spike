import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { validatePage } from '@poc/block-schema';
import { createMockData } from '@poc/data';
import { signToken } from '../src/lib/auth';

const STOREFRONT = 'http://localhost:3100';
const HARNESS = 'http://127.0.0.1:3101';
const FOREIGN_HARNESS = 'http://127.0.0.1:3102';
const EDITOR_PATH = '/_editor/store-a/home';

const devToken = () => signToken({ sub: 'user-a', tenantId: 'tenant-a', role: 'tenant' });

async function draftBannerTitle(): Promise<string> {
  const data = createMockData({ statePath: process.env.DATA_STATE_PATH });
  const draft = await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk');
  return String(draft.data.content.find((c) => c.type === 'Banner')!.props.title);
}

async function openEditor(page: Page, token?: string) {
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(STOREFRONT + EDITOR_PATH)}`);
  await page.evaluate((t) => (window as unknown as { setToken(t: string): void }).setToken(t), token ?? (await devToken()));
  const editor = page.frameLocator('#editor');
  return { editor, canvas: editor.frameLocator('#preview-frame') };
}

const banner = (canvas: FrameLocator) => canvas.locator('section[class*="banner"]');

function normalize(html: string): string {
  return html
    .replace(/\sdata-puck-[\w-]+(="[^"]*")?/g, '')
    .replace(/>\s+</g, '><')
    .replace(/\s+/g, ' ')
    .trim();
}

test('editor shows the draft banner title', async ({ page }) => {
  const { canvas } = await openEditor(page);
  await expect(banner(canvas).locator('h1')).toHaveText(await draftBannerTitle());

  const received = await page.evaluate(() => (window as unknown as { received: { type: string; height?: unknown }[] }).received);
  expect(received[0]).toEqual({ type: 'storefront:ready' });
  expect(received.some((m) => m.type === 'storefront:resize' && typeof m.height === 'number' && m.height > 0)).toBe(true);
});

test('changing the Banner title, saving and publishing shows the new title on store-a.localhost HTML', async ({
  page,
  request,
}) => {
  const title = `Нова назва ${Date.now()}`;
  const { editor, canvas } = await openEditor(page);
  await banner(canvas).click();
  const field = editor.getByRole('textbox', { name: 'title', exact: true });
  await field.fill(title);
  await expect(banner(canvas).locator('h1')).toHaveText(title);

  await editor.getByRole('button', { name: 'Зберегти' }).click();
  await expect(editor.getByRole('status').filter({ hasText: 'Чернетку збережено' })).toBeVisible();
  expect(await draftBannerTitle()).toBe(title);

  await editor.getByRole('button', { name: 'Опублікувати' }).click();
  await expect(editor.getByRole('status').filter({ hasText: 'Опубліковано' })).toBeVisible();

  const html = await (
    await request.get(`${STOREFRONT}/`, { headers: { host: 'store-a.localhost:3100' } })
  ).text();
  expect(html).toContain(title);
});

const WAITING = 'Очікуємо авторизацію від Meta4';

// The waiting text is server-rendered; only the marker proves the message listener is attached.
const listening = (editor: FrameLocator) => editor.locator('[data-bridge="listening"]', { hasText: WAITING });

async function staysUnauthenticated(editor: FrameLocator) {
  const deadline = Date.now() + 1_500;
  while (Date.now() < deadline) {
    await expect(listening(editor)).toBeVisible({ timeout: 100 });
    await expect(editor.locator('#preview-frame')).toHaveCount(0, { timeout: 100 });
    await new Promise((r) => setTimeout(r, 150));
  }
}

test('a message from an unlisted origin does not authenticate (no draft shown)', async ({ page }) => {
  const token = await devToken();

  // frame-ancestors makes the browser refuse to render the editor under an unlisted origin at all.
  const served = page.waitForResponse((r) => new URL(r.url()).pathname === EDITOR_PATH);
  await page.goto(`${FOREIGN_HARNESS}/?src=${encodeURIComponent(STOREFRONT + EDITOR_PATH)}`);
  expect((await served).status()).toBe(200);
  const foreign = page.frameLocator('#editor');
  await page.evaluate((t) => (window as unknown as { sendAuthNow(t: string): void }).sendAuthNow(t), token);
  const deadline = Date.now() + 1_500;
  while (Date.now() < deadline) {
    await expect(foreign.getByText(WAITING)).toHaveCount(0, { timeout: 100 });
    await expect(foreign.locator('#preview-frame')).toHaveCount(0, { timeout: 100 });
    await new Promise((r) => setTimeout(r, 150));
  }

  await page.goto(`${HARNESS}/?src=${encodeURIComponent(STOREFRONT + EDITOR_PATH)}`);
  const editor = page.frameLocator('#editor');
  await expect(listening(editor)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { received: { type: string }[] }).received.map((m) => m.type)))
    .toContain('storefront:ready');
  const frame = page.frame({ url: (u) => u.pathname === EDITOR_PATH })!;
  // Allowed origin, wrong sender: a sibling frame of the parent.
  await page.evaluate((t) => (window as unknown as { sendFromSibling(t: string): void }).sendFromSibling(t), token);
  await staysUnauthenticated(editor);
  // Wrong origin and wrong sender: the editor's own window.
  await frame.evaluate((t) => window.postMessage({ type: 'storefront:auth', token: t }, '*'), token);
  await staysUnauthenticated(editor);
});

test('under next start ?user= does not self-authenticate: the editor waits for the parent token', async ({ page }) => {
  const devTokenCalls: string[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === '/api/dev-token') devTokenCalls.push(r.url());
  });
  await page.goto(`${HARNESS}/?src=${encodeURIComponent(`${STOREFRONT}${EDITOR_PATH}?user=user-a`)}`);
  const editor = page.frameLocator('#editor');
  await expect(listening(editor)).toBeVisible();
  await staysUnauthenticated(editor);
  expect(devTokenCalls).toEqual([]);

  await page.evaluate(async (t) => (window as unknown as { setToken(t: string): void }).setToken(t), await devToken());
  await expect(banner(editor.frameLocator('#preview-frame')).locator('h1')).toHaveText(await draftBannerTitle());
  expect(devTokenCalls).toEqual([]);
});

test('a draft the API rejects shows the first validation issue and is not saved', async ({ page }) => {
  const before = await draftBannerTitle();
  const { editor, canvas } = await openEditor(page);
  await banner(canvas).click();
  await editor.getByRole('textbox', { name: 'ctaHref', exact: true }).fill('javascript:alert(1)');

  const data = createMockData({ statePath: process.env.DATA_STATE_PATH });
  const draft = (await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk')).data;
  const b = draft.content.find((c) => c.type === 'Banner')!;
  b.props.ctaHref = 'javascript:alert(1)';
  const result = validatePage(draft);
  if (result.ok) throw new Error('expected the page to be invalid');

  await editor.getByRole('button', { name: 'Зберегти' }).click();
  await expect(editor.getByRole('alert').filter({ hasText: result.issues[0]!.message })).toBeVisible();
  expect(await draftBannerTitle()).toBe(before);
  const latest = (await data.pages.getDraft('tenant-a', 'store-a', 'home', 'uk')).data;
  expect(latest.content.find((c) => c.type === 'Banner')!.props.ctaHref).not.toBe('javascript:alert(1)');
});

test('an invalid token shows an error instead of the draft', async ({ page }) => {
  const { editor } = await openEditor(page, 'not-a-token');
  await expect(editor.getByRole('alert').filter({ hasText: 'Сесія недійсна' })).toBeVisible();
  await expect(editor.locator('#preview-frame')).toHaveCount(0);
});

test('opened outside an iframe the editor asks to be opened from Meta4', async ({ page }) => {
  await page.goto(`${STOREFRONT}${EDITOR_PATH}`);
  await expect(page.getByText('Відкрийте редактор з Meta4')).toBeVisible();
  await expect(page.locator('#preview-frame')).toHaveCount(0);
});

test('the editor renders the same Banner markup as the public page', async ({ page, request }) => {
  // Publish the current draft so both sides render the same JSON whatever earlier tests left behind.
  const published = await request.post(`${STOREFRONT}/api/stores/store-a/publish`, {
    headers: { authorization: `Bearer ${await devToken()}` },
  });
  expect(published.ok()).toBe(true);

  const { canvas } = await openEditor(page);
  await expect(banner(canvas)).toHaveCount(1);
  const inEditor = normalize(await banner(canvas).evaluate((el) => el.outerHTML));

  const pub = await page.context().newPage();
  await pub.goto('http://store-a.localhost:3100/');
  await expect(pub.locator('section[class*="banner"]')).toHaveCount(1);
  const onSite = normalize(await pub.locator('section[class*="banner"]').evaluate((el) => el.outerHTML));

  expect(inEditor).toContain('<h1');
  expect(inEditor).toBe(onSite);
});
