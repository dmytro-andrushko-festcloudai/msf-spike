import { beforeEach, describe, expect, it, vi } from 'vitest';

let incoming: Record<string, string> = {};
vi.mock('next/headers', () => ({ headers: async () => new Headers(incoming) }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('next/server', async (original) => ({ ...(await original<object>()), connection: async () => undefined }));
vi.mock('../../../lib/preview', () => ({ previewTokenMatches: async () => true, blocksTokenValid: async () => true }));
const memo = new Map<string, unknown>();
vi.mock('next/cache', () => ({
  unstable_cache: (fn: () => unknown, key: string[]) => async () => {
    const k = JSON.stringify(key);
    if (!memo.has(k)) memo.set(k, await fn());
    return memo.get(k);
  },
}));

import { renderToStaticMarkup } from 'react-dom/server';
import type { PageData } from '@msf/block-schema';
import { getData } from '../../../lib/data';
import Page from './[[...slug]]/page';
import PreviewPage from '../../%5Fpreview/[storeId]/[slug]/page';
import { generateMetadata as layoutMetadata } from './layout';

const T = 'tenant-a';
const S = 'store-a';
const host = 'store-a.localhost';
const params = (slug?: string[]) => Promise.resolve({ host, slug }) as never;
const html = async (el: unknown) => renderToStaticMarkup((await el) as never);
const live = async () => html(Page({ params: params(['about']) }));
const preview = async () => html(PreviewPage({ params: Promise.resolve({ storeId: S, slug: 'about' }), searchParams: Promise.resolve({ pt: 'x' }) }));
const publish = () => getData().publish.create(T, S, 'user-a');
const settings = (patch: Parameters<ReturnType<typeof getData>['stores']['updateSettings']>[2]) => getData().stores.updateSettings(T, S, patch);

const contactBlocks = [
  { type: 'Text', props: { id: 'c-mail', text: 'name@example.com', source: 'site.email' } },
  { type: 'Text', props: { id: 'c-phone', text: '+380 00 000 0000', source: 'site.phone' } },
];

async function addContacts(storeId = S, tenantId = T) {
  const d = getData();
  const draft = await d.pages.getDraft(tenantId, storeId, 'about', 'uk');
  const data: PageData = { ...draft.data, content: [...draft.data.content, ...(contactBlocks as never)] };
  await d.pages.saveDraft(tenantId, storeId, 'about', 'uk', data, 'editor', 'user-a');
}

beforeEach(() => {
  delete (globalThis as { __pocData?: unknown }).__pocData;
  incoming = {};
  memo.clear();
});

describe('contacts shown by the site', () => {
  it('show the published e-mail and phone as plain text where the owner put the blocks', async () => {
    await settings({ contact: { email: 'hello@shop.test', phone: '+380 44 123 45 67' } });
    await addContacts();
    await publish();
    const page = await live();
    expect(page).toContain('>hello@shop.test<');
    expect(page).toContain('>+380 44 123 45 67<');
    expect(page).not.toContain('mailto:');
    expect(page).not.toContain('name@example.com');
  });

  it('draw nothing for a value that is not set', async () => {
    await settings({ contact: { email: 'hello@shop.test' } });
    await addContacts();
    await publish();
    const page = await live();
    expect(page).toContain('hello@shop.test');
    expect(page).not.toContain('+380 00 000 0000');
  });

  it('draw nothing at all for a site without contacts', async () => {
    await addContacts();
    await publish();
    const page = await live();
    expect(page).not.toContain('name@example.com');
    expect(page).not.toContain('+380 00 000 0000');
  });

  it('keep the draft values out of the live page, and show them in the preview', async () => {
    await settings({ contact: { email: 'old@shop.test' } });
    await addContacts();
    await publish();
    await settings({ contact: { email: 'draft@shop.test', phone: '+380 99 999 99 99' } });
    memo.clear();
    const page = await live();
    expect(page).toContain('old@shop.test');
    expect(page).not.toContain('draft@shop.test');
    expect(page).not.toContain('+380 99 999 99 99');
    const draftPage = await preview();
    expect(draftPage).toContain('draft@shop.test');
    expect(draftPage).not.toContain('old@shop.test');
  });

  it('move to the live page with the publication, and go back with a rollback', async () => {
    await addContacts();
    const first = await publish();
    await settings({ contact: { email: 'new@shop.test' } });
    await publish();
    memo.clear();
    expect(await live()).toContain('new@shop.test');
    await getData().publish.rollback(T, S, first.id, 'user-a');
    memo.clear();
    expect(await live()).not.toContain('new@shop.test');
  });

  it('never carry the contacts of another site', async () => {
    const d = getData();
    const other = await d.stores.create(T, { name: 'Other', subdomain: 'other-contacts', templateId: 'tpl-business' }, 'user-a');
    await d.stores.updateSettings(T, other.id, { contact: { email: 'other@shop.test', phone: '+1 202 555 0100' } });
    await addContacts(other.id);
    await d.publish.create(T, other.id, 'user-a');
    const otherHost = 'other-contacts.localhost';
    const otherPage = await html(Page({ params: Promise.resolve({ host: otherHost, slug: ['about'] }) as never }));
    expect(otherPage).toContain('>other@shop.test<');
    await addContacts();
    await publish();
    const page = await live();
    expect(page).not.toContain('other@shop.test');
    expect(page).not.toContain('+1 202 555 0100');
  });

  it('are not in the public routes of the site', async () => {
    await settings({ contact: { email: 'hello@shop.test' }, analytics: { searchConsole: 'abcDEF123_-xyz789' } });
    await publish();
    const { GET: robots } = await import('./robots.txt/route');
    const res = await robots(new Request(`http://${host}/robots.txt`, { headers: { host } }), { params: Promise.resolve({ host }) });
    expect(await res.text()).not.toContain('hello@shop.test');
  });
});

describe('the Search Console verification of the site', () => {
  const CODE = 'abcDEF123_-xyz789';
  const verification = async (forHost = host) => (await layoutMetadata({ params: Promise.resolve({ host: forHost }) as never })).verification;

  it('is the code stored in the published settings, and nothing else', async () => {
    await settings({ analytics: { searchConsole: `<meta name="google-site-verification" content="${CODE}">` } });
    await publish();
    expect(await verification()).toEqual({ google: CODE });
  });

  it('is absent without a code, and for a code that is only in the draft', async () => {
    await publish();
    expect(await verification()).toBeUndefined();
    await settings({ analytics: { searchConsole: CODE } });
    memo.clear();
    expect(await verification()).toBeUndefined();
  });

  it('follows a publication and a rollback', async () => {
    const first = await publish();
    await settings({ analytics: { searchConsole: CODE } });
    await publish();
    memo.clear();
    expect(await verification()).toEqual({ google: CODE });
    await getData().publish.rollback(T, S, first.id, 'user-a');
    memo.clear();
    expect(await verification()).toBeUndefined();
  });

  it('is checked again before it is written, so a hand edited state cannot put markup in the head', async () => {
    await publish();
    for (const bad of ['"><script>alert(1)</script>', 'abc def', `${CODE}" content="x`, 'short']) {
      memo.clear();
      vi.spyOn(getData().pages, 'getLiveSettings').mockResolvedValueOnce({ seo: {}, analytics: { searchConsole: bad } } as never);
      expect(await verification(), bad).toBeUndefined();
    }
  });

  it('is the code of the site asked for, not of another one', async () => {
    const d = getData();
    const other = await d.stores.create(T, { name: 'Other', subdomain: 'other-console', templateId: 'tpl-fashion' }, 'user-a');
    await d.stores.updateSettings(T, other.id, { analytics: { searchConsole: 'otherCODE_123456' } });
    await d.publish.create(T, other.id, 'user-a');
    await publish();
    expect(await verification()).toBeUndefined();
    expect(await verification('other-console.localhost')).toEqual({ google: 'otherCODE_123456' });
  });

  it('is nothing for an unknown host', async () => {
    expect(await verification('nobody.localhost')).toBeUndefined();
  });
});
