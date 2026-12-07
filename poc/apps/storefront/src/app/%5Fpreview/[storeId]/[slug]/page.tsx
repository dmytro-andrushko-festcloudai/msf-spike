import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { NotFoundError } from '@poc/data';
import { getData } from '../../../../lib/data';
import { previewTokenMatches } from '../../../../lib/preview';
import { renderPage } from '../../../../lib/render-page';
import { DEFAULT_LOCALE } from '../../../../lib/site';

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ storeId: string; slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function loadDraft(storeId: string, slug: string) {
  const data = getData();
  try {
    // The preview token, not a session, authorizes this read, so the owner comes from the store record.
    const tenantId = await data.stores.ownerOf(storeId);
    const store = await data.stores.get(tenantId, storeId);
    const draft = await data.pages.getDraft(tenantId, storeId, slug, DEFAULT_LOCALE);
    return { store, draft, products: await data.catalog.products(store.collectionId) };
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export default async function PreviewPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { storeId, slug } = await params;
  const { pt } = await searchParams;
  // The proxy already answered 403 for a bad token; this guards against the page being reached any other way.
  if (!(await previewTokenMatches(storeId, slug, typeof pt === 'string' ? pt : null))) notFound();

  const loaded = await loadDraft(storeId, slug);
  if (!loaded) notFound();
  const { store, draft, products } = loaded;
  return renderPage(draft.data, store.theme, (id) => (id === store.collectionId ? products : []));
}
