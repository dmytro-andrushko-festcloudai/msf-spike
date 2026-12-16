import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { blockDefinitions } from '@msf/block-schema';
import { DEMO_PRODUCT } from '@msf/blocks';
import { DEMO_COLLECTION, asBlockType, needsProduct, parseVariant, previewTree, themeOfStore } from '../../../lib/blocks';
import { blocksTokenValid } from '../../../lib/preview';
import { getData } from '../../../lib/data';
import { renderPage } from '../../../lib/render-page';

export const metadata: Metadata = { robots: { index: false, follow: false } };

type Params = Promise<{ type: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const SAMPLE_LANGUAGES = [
  { locale: 'en', href: '/' },
  { locale: 'uk', href: '/uk' },
];

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);

export default async function BlockPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await connection();
  const { type: rawType } = await params;
  const q = await searchParams;
  // The proxy already answered 403 for a bad token; this guards against the page being reached any other way.
  if (!(await blocksTokenValid(one(q.pt) ?? null))) notFound();

  const type = asBlockType(rawType);
  const variant = type && parseVariant(one(q.variant), type);
  if (!type || variant === null) notFound();

  const example = blockDefinitions[type].examples[variant] as Record<string, unknown>;
  const catalog = type === 'ProductList' ? await getData().catalog.products(DEMO_COLLECTION) : [];
  const products = catalog.map(({ id, name, price, imageUrl }) => ({ id, name, price, imageUrl }));
  const theme = await themeOfStore(one(q.theme));
  const data = { content: previewTree(type, example, `${type}-${variant}`), root: { props: {} } };
  const context = needsProduct(type) ? { product: DEMO_PRODUCT } : type === 'SiteHeader' ? { siteName: 'Clay Shop', languages: SAMPLE_LANGUAGES } : type === 'SiteFooter' ? { siteName: 'Clay Shop', languages: SAMPLE_LANGUAGES, site: { email: 'hello@clay.example', phone: '+380 44 000 00 00' } } : {};
  return renderPage(data, theme, { products, shop: false }, context);
}
