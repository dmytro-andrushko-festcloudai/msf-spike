import { isSafeHrefValue, validatePage, walkNodes, type PageNode } from '@msf/block-schema';
import { describe, expect, it } from 'vitest';
import { notFoundPageData } from './shop-pages';
import { SHOP_TEXTS, shopTextsOf } from './shop-texts';

const frame = {
  header: [{ type: 'Stack', props: { id: 'site-header', as: 'header', children: [] } }],
  footer: [{ type: 'Stack', props: { id: 'site-footer', as: 'footer', children: [] } }],
} as never;

const nodes = (data: ReturnType<typeof notFoundPageData>) => {
  const all: PageNode[] = [];
  walkNodes(data.content, (node) => all.push(node));
  return all;
};
const hrefs = (data: ReturnType<typeof notFoundPageData>) => nodes(data).flatMap((n) => (typeof n.props.href === 'string' ? [n.props.href] : []));
const texts = (data: ReturnType<typeof notFoundPageData>) => nodes(data).flatMap((n) => [n.props.text, n.props.label].filter((v): v is string => typeof v === 'string'));

describe.each(['en', 'uk', 'pl'])('the standard 404 page in %s', (locale) => {
  const words = shopTextsOf(locale);

  it.each([true, false])('is a valid page with unique ids and safe links (shop: %s)', (shop) => {
    const data = notFoundPageData(frame, locale, shop);
    const checked = validatePage(data);
    expect(checked.ok ? [] : checked.issues).toEqual([]);
    const ids = nodes(data).map((n) => n.props.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const href of hrefs(data)) expect(isSafeHrefValue(href), href).toBe(true);
  });

  it('keeps the site header and footer of the frame as they are, around the content', () => {
    const { content } = notFoundPageData(frame, locale, true);
    expect(content[0]).toBe((frame as { header: PageNode[] }).header[0]);
    expect(content.at(-1)).toBe((frame as { footer: PageNode[] }).footer[0]);
  });

  it('says what happened, with a way back home', () => {
    const data = notFoundPageData(frame, locale, false);
    expect(texts(data)).toEqual(expect.arrayContaining(['404', words.notFoundHeading, words.notFoundSubtitle, words.notFoundButton]));
    expect(nodes(data).find((n) => n.props.text === words.notFoundHeading)?.props.variant).toBe('h1');
    expect(nodes(data).find((n) => n.props.label === words.notFoundButton)?.props.href).toBe('/');
    expect(data.root.props.title).toBe(words.notFoundHeading);
  });

  it('has no badge above the large 404', () => {
    expect(nodes(notFoundPageData(frame, locale, true)).some((n) => n.type === 'Badge')).toBe(false);
  });

  it('offers the catalog and a list of products on a site with a shop', () => {
    const data = notFoundPageData(frame, locale, true);
    expect(nodes(data).find((n) => n.props.label === words.notFoundCatalog)?.props.href).toBe('/products');
    expect(nodes(data).find((n) => n.props.text === words.notFoundAll)?.props.href).toBe('/products');
    const list = nodes(data).find((n) => n.type === 'ProductList');
    expect(list?.props).toMatchObject({ loadMore: true, pageSize: 3, columns: 3, adaptive: { tablet: { columns: 2 }, mobile: { columns: 1 } } });
    expect(texts(data)).toContain(words.notFoundMore);
  });

  it('links only to the home page on a site without a shop', () => {
    const data = notFoundPageData(frame, locale, false);
    expect(hrefs(data)).toEqual(['/']);
    expect(nodes(data).some((n) => n.type === 'ProductList')).toBe(false);
    expect(texts(data)).not.toContain(words.notFoundCatalog);
  });

  it('stacks the buttons on a phone', () => {
    const data = notFoundPageData(frame, locale, true);
    const row = nodes(data).find((n) => n.props.id === 'not-found-actions');
    expect(row?.props.adaptive).toMatchObject({ mobile: { direction: 'column' } });
  });
});

it('has the words in every language', () => {
  for (const locale of Object.keys(SHOP_TEXTS)) {
    for (const key of ['notFoundHeading', 'notFoundSubtitle', 'notFoundButton', 'notFoundCatalog', 'notFoundMore', 'notFoundAll'] as const) {
      expect(SHOP_TEXTS[locale as keyof typeof SHOP_TEXTS][key], `${locale} ${key}`).toBeTruthy();
    }
  }
});
