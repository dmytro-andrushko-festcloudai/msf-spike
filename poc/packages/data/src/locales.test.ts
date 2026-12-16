import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError, createMockData, type DataStore } from './index';

const T = 'tenant-a';
const OTHER = 'tenant-b';

async function setup() {
  const d = createMockData();
  const s = await d.stores.create(T, { name: 'Shop', subdomain: 'lang-site', templateId: 'tpl-fashion' }, 'user-a');
  return { d, id: s.id };
}

const logoOf = (data: { content: { type: string; props: Record<string, unknown> }[] }) => {
  const header = data.content.find((n) => n.props.id === 'site-header')!;
  const block = (header.props.children as { type: string; props: Record<string, unknown> }[]).find((n) => n.type === 'SiteHeader')!;
  return (block.props.items as { label: string }[])[0]!.label;
};

const rejects = async (p: Promise<unknown>, type: new (...a: never[]) => Error, message?: string) => {
  const error = await p.then(() => undefined, (e: unknown) => e);
  expect(error).toBeInstanceOf(type);
  if (message) expect((error as Error).message).toBe(message);
};

describe('the languages of a site', () => {
  it('start with the one the site was made in, which is the default', async () => {
    const { d, id } = await setup();
    const list = await d.locales.list(T, id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ locale: 'uk', isDefault: true });
    expect(list[0]!.pages).toBeGreaterThan(0);
    expect(list[0]!.name.length).toBeGreaterThan(2);
  });

  it('get another language with a copy of the pages that are then independent', async () => {
    const { d, id } = await setup();
    const before = (await d.pages.list(T, id)).filter((p) => p.locale === 'uk').length;
    const list = await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    expect(list.map((l) => [l.locale, l.isDefault])).toEqual([['uk', true], ['en', false]]);
    expect(list[1]!.pages).toBe(before);

    const home = await d.pages.getDraft(T, id, 'home', 'en');
    await d.pages.saveDraft(T, id, 'home', 'en', { ...home.data, root: { props: { title: 'Home' } } }, 'editor', 'user-a');
    expect((await d.pages.getDraft(T, id, 'home', 'uk')).data.root.props.title).not.toBe('Home');
  });

  it('get no pages when the copy is not asked for, and nothing goes live by itself', async () => {
    const { d, id } = await setup();
    await d.publish.create(T, id, 'user-a');
    const list = await d.locales.add(T, id, { locale: 'pl' });
    expect(list[1]).toMatchObject({ locale: 'pl', published: 0 });
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    expect(await d.pages.getPublished(id, 'home', 'en')).toBeNull();
    expect((await d.locales.list(T, id)).find((l) => l.locale === 'en')!.published).toBe(0);
  });

  it('are refused when they are not on the list, are already there, or are not a plain language code', async () => {
    const { d, id } = await setup();
    for (const locale of ['de', 'EN', '__proto__', 'constructor', '', 5, null, undefined, 'en-US']) {
      await rejects(d.locales.add(T, id, { locale }), ValidationError, 'This language is not supported');
    }
    await rejects(d.locales.add(T, id, { locale: 'uk' }), ValidationError, 'This language is already on your site');
    expect((await d.locales.list(T, id)).map((l) => l.locale)).toEqual(['uk']);
  });

  it('accept pages only in a language the site has', async () => {
    const { d, id } = await setup();
    for (const locale of ['en', 'de', '__proto__', '../uk', '']) {
      await rejects(d.pages.create(T, id, { locale, title: 'About us' }), ValidationError, 'This language is not on your site');
      await rejects(d.pages.getDraft(T, id, 'home', locale), ValidationError, 'This language is not on your site');
      await rejects(d.pages.saveDraft(T, id, 'home', locale, { content: [], root: { props: {} } } as never, 'editor', 'u'), ValidationError, 'This language is not on your site');
      await rejects(d.publish.create(T, id, 'u', { pages: [{ slug: 'home', locale }] }), ValidationError, 'This language is not on your site');
    }
    await rejects(d.pages.getDraft(T, id, 'nope', 'uk'), NotFoundError);
    await d.locales.add(T, id, { locale: 'en' });
    await expect(d.pages.create(T, id, { locale: 'en', title: 'About us' })).resolves.toBeTruthy();
  });

  it('never have a page address that reads as a language', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en' });
    for (const slug of ['en', 'pl', 'de', 'pt-br']) {
      await rejects(d.pages.create(T, id, { locale: 'uk', title: 'Page', slug }), ValidationError, 'This address is reserved for a language');
    }
    const page = await d.pages.create(T, id, { locale: 'uk', title: 'Page', slug: 'about-us' });
    expect(page.slug).toBe('about-us');
    await rejects(d.pages.rename(T, id, 'about-us', 'uk', { slug: 'en' }), ValidationError, 'This address is reserved for a language');
    const named = await d.pages.create(T, id, { locale: 'uk', title: 'En' });
    expect(named.slug).not.toBe('en');
  });
});

describe('the header and footer of each language', () => {
  it('are separate: a change in one language does not reach another, in the draft or on the site', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    const en = await d.pages.getDraft(T, id, 'home', 'en');
    const ukBefore = logoOf((await d.pages.getDraft(T, id, 'home', 'uk')).data as never);
    const content = JSON.parse(JSON.stringify(en.data.content)) as { props: Record<string, unknown> }[];
    const header = content.find((n) => n.props.id === 'site-header')!;
    const block = (header.props.children as { type: string; props: Record<string, unknown> }[]).find((n) => n.type === 'SiteHeader')!;
    (block.props.items as { label: string }[])[0]!.label = 'English shop';
    await d.pages.saveDraft(T, id, 'home', 'en', { ...en.data, content } as never, 'editor', 'user-a');

    expect(logoOf((await d.pages.getDraft(T, id, 'home', 'en')).data as never)).toBe('English shop');
    expect(logoOf((await d.pages.getDraft(T, id, 'home', 'uk')).data as never)).toBe(ukBefore);

    await d.publish.create(T, id, 'user-a');
    expect(logoOf((await d.pages.getPublished(id, 'home', 'en'))!.data as never)).toBe('English shop');
    expect(logoOf((await d.pages.getPublished(id, 'home', 'uk'))!.data as never)).toBe(ukBefore);
  });
});

describe('changing the default language', () => {
  it('needs a home page in that language first', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en' });
    await rejects(d.locales.setDefault(T, id, 'en'), ValidationError, 'Create the home page in this language first');
    await d.publish.create(T, id, 'user-a');
    await d.locales.add(T, id, { locale: 'pl', copyFrom: true });
    await rejects(d.locales.setDefault(T, id, 'pl'), ValidationError, 'Publish the home page in this language first');
  });

  it('moves the home page and the addresses without a prefix to the new language once it is published', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    await d.publish.create(T, id, 'user-a');
    const list = await d.locales.setDefault(T, id, 'en');
    expect(list.map((l) => [l.locale, l.isDefault])).toEqual([['en', true], ['uk', false]]);
    const pages = await d.pages.list(T, id);
    expect(pages.filter((p) => p.home).map((p) => p.locale)).toEqual(['en']);
    expect(pages.filter((p) => p.liveHome).map((p) => p.locale)).toEqual(['en']);
    await rejects(d.locales.setDefault(T, id, 'de'), ValidationError, 'This language is not supported');
    await rejects(d.locales.setDefault(T, id, 'pl'), ValidationError, 'This language is not on your site');
  });
});

describe('removing a language', () => {
  it('needs a confirmation and is never the default one', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    await rejects(d.locales.remove(T, id, 'en', undefined), ValidationError, 'Confirm that you want to delete this');
    await rejects(d.locales.remove(T, id, 'en', 'true'), ValidationError, 'Confirm that you want to delete this');
    await rejects(d.locales.remove(T, id, 'uk', true), ValidationError, 'Make another language the default before removing this one');
    await rejects(d.locales.remove(T, id, 'pl', true), ValidationError, 'This language is not on your site');
    expect((await d.locales.list(T, id)).map((l) => l.locale)).toEqual(['uk', 'en']);
  });

  it('erases its drafts and what was published in it and leaves the other languages alone', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    await d.publish.create(T, id, 'user-a');
    expect(await d.pages.getPublished(id, 'home', 'en')).not.toBeNull();
    const list = await d.locales.remove(T, id, 'en', true);
    expect(list.map((l) => l.locale)).toEqual(['uk']);
    expect(await d.pages.getPublished(id, 'home', 'en')).toBeNull();
    expect(await d.pages.getPublished(id, 'home', 'uk')).not.toBeNull();
    expect((await d.pages.list(T, id)).some((p) => p.locale === 'en')).toBe(false);
    await rejects(d.pages.getDraft(T, id, 'home', 'en'), ValidationError, 'This language is not on your site');
    await d.locales.add(T, id, { locale: 'en' });
    expect((await d.locales.list(T, id)).find((l) => l.locale === 'en')).toMatchObject({ published: 0 });
    await rejects(d.pages.getDraft(T, id, 'home', 'en'), NotFoundError);
  });
});

describe('who may change the languages', () => {
  it('is the owner of the site only', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en', copyFrom: true });
    const calls: ((d: DataStore) => Promise<unknown>)[] = [
      (x) => x.locales.list(OTHER, id),
      (x) => x.locales.add(OTHER, id, { locale: 'pl' }),
      (x) => x.locales.setDefault(OTHER, id, 'en'),
      (x) => x.locales.remove(OTHER, id, 'en', true),
    ];
    for (const call of calls) await rejects(call(d), ForbiddenError);
    expect((await d.locales.list(T, id)).map((l) => l.locale)).toEqual(['uk', 'en']);
  });
});

describe('a state file from before the languages', () => {
  it('keeps its one header and footer as the default language\'s', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'locales-'));
    const statePath = join(dir, 'state.json');
    const first = createMockData({ statePath });
    const s = await first.stores.create(T, { name: 'Shop', subdomain: 'old-site', templateId: 'tpl-fashion' }, 'user-a');
    await first.publish.create(T, s.id, 'user-a');
    const was = logoOf((await first.pages.getPublished(s.id, 'home', 'uk'))!.data as never);

    const raw = JSON.parse(readFileSync(statePath, 'utf8'));
    const store = raw.stores[s.id];
    store.layout = store.layouts.uk;
    delete store.layouts;
    for (const version of raw.versions[s.id].list) {
      version.layout = version.layouts.uk;
      delete version.layouts;
    }
    writeFileSync(statePath, JSON.stringify(raw));

    const reread = createMockData({ statePath });
    expect(logoOf((await reread.pages.getDraft(T, s.id, 'home', 'uk')).data as never)).toBe(was);
    expect(logoOf((await reread.pages.getPublished(s.id, 'home', 'uk'))!.data as never)).toBe(was);
  });
});

describe('a language added without a copy', () => {
  const slugsOf = async (d: DataStore, id: string, locale: string) =>
    (await d.pages.list(T, id)).filter((p) => p.locale === locale).map((p) => p.slug).sort();
  const textsOf = (data: unknown) => [...JSON.stringify(data).matchAll(/"(?:text|label|title)":"([^"]*)"/g)].map((m) => m[1]);

  it('gets the system pages and the 404 page in its own words, as drafts', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'pl' });
    expect(await slugsOf(d, id, 'pl')).toEqual(['404', 'cart', 'checkout', 'order', 'product', 'products']);
    expect((await d.pages.getDraft(T, id, 'cart', 'pl')).data.root.props.title).toBe('Koszyk');
    expect((await d.pages.getDraft(T, id, 'products', 'pl')).data.root.props.title).toBe('Produkty');
    expect(textsOf((await d.pages.getDraft(T, id, 'product', 'pl')).data)).toEqual(expect.arrayContaining(['Dodaj do koszyka', 'Ilość']));
    expect(textsOf((await d.pages.getDraft(T, id, '404', 'pl')).data)).toContain('Nie znaleziono tej strony.');
    expect(await d.pages.getPublished(id, 'cart', 'pl')).toBeNull();
  });

  it('gets the texts of each language it is added in, never the default language', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'en' });
    expect((await d.pages.getDraft(T, id, 'cart', 'en')).data.root.props.title).toBe('Cart');
    expect(textsOf((await d.pages.getDraft(T, id, '404', 'en')).data)).toContain('This page could not be found.');
  });

  it('does not touch the pages of the default language', async () => {
    const { d, id } = await setup();
    const before = await slugsOf(d, id, 'uk');
    await d.locales.add(T, id, { locale: 'pl' });
    expect(await slugsOf(d, id, 'uk')).toEqual(before);
  });

  it('puts the 404 page alone in a site without a shop', async () => {
    const { d, id } = await setup();
    await d.stores.update(T, id, { shopEnabled: false });
    await d.locales.add(T, id, { locale: 'pl' });
    expect(await slugsOf(d, id, 'pl')).toEqual(['404']);
  });

  it('wears the header and footer of the site in that language, not a copy of the pages', async () => {
    const { d, id } = await setup();
    await d.locales.add(T, id, { locale: 'pl' });
    const cart = (await d.pages.getDraft(T, id, 'cart', 'pl')).data.content;
    expect(cart.some((n) => n.props.id === 'site-header')).toBe(true);
  });

  it('leaves a copied language with the copied pages only', async () => {
    const { d, id } = await setup();
    const uk = await slugsOf(d, id, 'uk');
    await d.locales.add(T, id, { locale: 'pl', copyFrom: true });
    expect(await slugsOf(d, id, 'pl')).toEqual(uk);
  });
});
