import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DEMO_PRODUCT } from '@msf/blocks';
import { connection } from 'next/server';
import { NotFoundError, defaultLocaleOf, settingsOrDefault } from '@msf/data';
import { getData } from '../../../../lib/data';
import { mediaMapOf } from '../../../../lib/media-map';
import { previewTokenMatches } from '../../../../lib/preview';
import { buildMetadata } from '../../../../lib/seo';
import { renderPage, usesHomeOverlay } from '../../../../lib/render-page';
import { languageLinksOf, listsLanguages } from '../../../../lib/language-links';
import { contactsOf } from '../../../../lib/site-contacts';
import { productContextOf, siteShopOf } from '../../../../lib/shop-products';

const ROBOTS: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ storeId: string; slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function loadDraft(storeId: string, slug: string) {
  const data = getData();
  try {
    // The preview token, not a session, authorizes this read, so the owner comes from the store record.
    const tenantId = await data.stores.ownerOf(storeId);
    const store = await data.stores.get(tenantId, storeId);
    const draft = await data.pages.getDraft(tenantId, storeId, slug, defaultLocaleOf(store));
    // A preview has no product pages or cart of its own: the grid shows the products without links or buying.
    const home = usesHomeOverlay(draft.data.content) && (await data.pages.list(tenantId, storeId)).some((p) => p.slug === slug && p.home);
    return { store, draft, home, site: { ...(await siteShopOf(store)), shop: false } };
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  await connection();
  const { storeId, slug } = await params;
  const { pt } = await searchParams;
  if (!(await previewTokenMatches(storeId, slug, typeof pt === 'string' ? pt : null))) return ROBOTS;
  const loaded = await loadDraft(storeId, slug);
  if (!loaded) return ROBOTS;
  const props = (loaded.draft.data.root?.props ?? {}) as Record<string, unknown>;
  return {
    ...ROBOTS,
    ...buildMetadata({
      pageTitle: typeof props.title === 'string' ? props.title : undefined,
      pageDescription: typeof props.description === 'string' ? props.description : undefined,
      siteName: loaded.store.name,
      seo: settingsOrDefault(loaded.store.settings).seo,
    }),
  };
}

export default async function PreviewPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { storeId, slug } = await params;
  const { pt } = await searchParams;
  // The proxy already answered 403 for a bad token; this guards against the page being reached any other way.
  if (!(await previewTokenMatches(storeId, slug, typeof pt === 'string' ? pt : null))) notFound();

  const loaded = await loadDraft(storeId, slug);
  if (!loaded) notFound();
  const { store, draft, home, site } = loaded;
  const locale = defaultLocaleOf(store);
  const media = await mediaMapOf(draft.data, store.tenantId, store.id);
  const contacts = contactsOf(store.settings);
  const languages = listsLanguages(draft.data.content) ? await languageLinksOf(store, locale, null) : undefined;
  if (slug !== 'product') return renderPage(draft.data, store.theme, site, { locale, media, languages, home, site: contacts, siteName: store.name });
  const first = (await getData().shop.products(store.tenantId, store.id)).find((x) => x.visible);
  return renderPage(draft.data, store.theme, site, { locale, media, languages, site: contacts, siteName: store.name, product: first ? productContextOf(first) : DEMO_PRODUCT });
}
