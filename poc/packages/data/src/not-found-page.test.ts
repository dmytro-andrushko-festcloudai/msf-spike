import { describe, expect, it } from 'vitest';
import { ForbiddenError, createJobs, createMockData } from './index';

const T = 'tenant-a';
const OTHER = 'tenant-b';

const hasHome = (data: unknown) => JSON.stringify(data).includes('"href":"/"');

describe('the 404 page of a new site', () => {
  it.each([
    ['with a shop', 'tpl-fashion'],
    ['without a shop', 'tpl-business'],
  ])('is made with the site, %s, in its language and can be edited', async (_name, templateId) => {
    const d = createMockData();
    const site = await d.stores.create(T, { name: 'Site', subdomain: `nf-${templateId}`, templateId }, 'user-a');
    const locale = site.locales[0]!;
    const draft = await d.pages.getDraft(T, site.id, '404', locale);
    expect(draft.data.root.props.title).toEqual(expect.any(String));
    expect(hasHome(draft.data)).toBe(true);
    expect((await d.pages.list(T, site.id)).some((p) => p.slug === '404' && p.locale === locale)).toBe(true);

    await d.pages.saveDraft(T, site.id, '404', locale, { ...draft.data, root: { props: { title: 'Lost' } } }, 'editor', 'user-a');
    expect((await d.pages.getDraft(T, site.id, '404', locale)).data.root.props.title).toBe('Lost');
  });

  it('goes live with the first publish of a provisioned site', async () => {
    const d = createMockData();
    const job = await createJobs(d).start(T, { name: 'Prov', subdomain: 'nf-prov', templateId: 'tpl-business', createdBy: 'user-a' } as never);
    expect(job.status).toBe('done');
    const site = await d.stores.get(T, job.storeId!);
    expect(await d.pages.getPublished(site.id, '404', site.locales[0]!)).toBeNull();
    await d.publish.create(T, site.id, 'user-a');
    const live = await d.pages.getPublished(site.id, '404', site.locales[0]!);
    expect(live).not.toBeNull();
    expect(hasHome(live!.data)).toBe(true);
  });

  it('is not made twice when the template already has one', async () => {
    const d = createMockData();
    const a = await d.stores.create(T, { name: 'A', subdomain: 'nf-a', templateId: 'tpl-business' }, 'user-a');
    const pages = (await d.pages.list(T, a.id)).filter((p) => p.slug === '404');
    expect(pages).toHaveLength(1);
  });

  it('stays inside its own site and tenant', async () => {
    const d = createMockData();
    const a = await d.stores.create(T, { name: 'A', subdomain: 'nf-iso-a', templateId: 'tpl-business' }, 'user-a');
    const b = await d.stores.create(OTHER, { name: 'B', subdomain: 'nf-iso-b', templateId: 'tpl-business' }, 'user-b');
    await expect(d.pages.getDraft(OTHER, a.id, '404', a.locales[0]!)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(d.pages.getDraft(T, b.id, '404', b.locales[0]!)).rejects.toBeInstanceOf(ForbiddenError);
    await d.pages.saveDraft(T, a.id, '404', a.locales[0]!, { content: [], root: { props: { title: 'Only A' } } }, 'editor', 'user-a');
    expect((await d.pages.getDraft(OTHER, b.id, '404', b.locales[0]!)).data.root.props.title).not.toBe('Only A');
  });

  it.each([
    ['with a shop', 'tpl-fashion', true],
    ['without a shop', 'tpl-business', false],
  ])('has the catalog button and products only on a site %s', async (_name, templateId, shop) => {
    const d = createMockData();
    const site = await d.stores.create(T, { name: 'Site', subdomain: `nfs-${templateId}`, templateId }, 'user-a');
    const json = JSON.stringify((await d.pages.getDraft(T, site.id, '404', site.locales[0]!)).data);
    expect(json.includes('"id":"not-found-catalog"')).toBe(shop);
    expect(json.includes('"type":"ProductList"')).toBe(shop);
  });

  it('gives a language added to a shop the shop variant of the page', async () => {
    const d = createMockData();
    const site = await d.stores.create(T, { name: 'Site', subdomain: 'nfs-lang', templateId: 'tpl-fashion' }, 'user-a');
    await d.locales.add(T, site.id, { locale: 'pl' });
    expect(JSON.stringify((await d.pages.getDraft(T, site.id, '404', 'pl')).data)).toContain('"id":"not-found-catalog"');
  });
});
