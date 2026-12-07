import type { PageData } from '@poc/block-schema';
import type { Product, PublishVersion, Revision, Store } from './types';
import { PLATFORM_TENANT } from './types';

export interface State {
  stores: Record<string, Store>;
  pages: Record<string, Revision[]>;
  versions: Record<string, { list: PublishVersion[]; currentId: string | null }>;
  products: Product[];
}

export const pageKey = (storeId: string, slug: string, locale: string) => `${storeId}\u0000${slug}\u0000${locale}`;

const LOCALE = 'uk';
export const SEED_ACTOR = 'seed';
const PAGE_SLUGS = ['home', 'catalog', 'about', 'contact'] as const;

interface Flavor {
  id: string;
  tenantId: string;
  name: string;
  isTemplate: boolean;
  primary: string;
  tagline: string;
}

const FLAVORS: Flavor[] = [
  { id: 'store-a', tenantId: 'tenant-a', name: 'Магазин A', isTemplate: false, primary: '#2563eb', tagline: 'Одяг для щоденного життя' },
  { id: 'store-b1', tenantId: 'tenant-b', name: 'Магазин B1', isTemplate: false, primary: '#059669', tagline: 'Свіжі продукти щодня' },
  { id: 'store-b2', tenantId: 'tenant-b', name: 'Магазин B2', isTemplate: false, primary: '#dc2626', tagline: 'Подарунки на будь-яку нагоду' },
  { id: 'tpl-fashion', tenantId: PLATFORM_TENANT, name: 'Мода', isTemplate: true, primary: '#7c3aed', tagline: 'Нова колекція вже тут' },
  { id: 'tpl-grocery', tenantId: PLATFORM_TENANT, name: 'Бакалія', isTemplate: true, primary: '#ea580c', tagline: 'Усе для вашої кухні' },
];

const chrome = (f: Flavor, key: string) => [
  {
    type: 'Header' as const,
    props: {
      id: `${key}-header`,
      logoText: f.name,
      links: [
        { label: 'Головна', href: '/' },
        { label: 'Каталог', href: '/catalog' },
        { label: 'Про нас', href: '/about' },
        { label: 'Контакти', href: '/contact' },
      ],
    },
  },
];

const footer = (f: Flavor, key: string) => ({
  type: 'Footer' as const,
  props: { id: `${key}-footer`, copyright: `© 2026 ${f.name}`, links: [{ label: 'Контакти', href: '/contact' }] },
});

function pageFor(f: Flavor, slug: (typeof PAGE_SLUGS)[number]): PageData {
  const k = slug;
  switch (slug) {
    case 'home':
      return {
        root: { props: { title: `${f.name} — головна` } },
        content: [
          ...chrome(f, k),
          {
            type: 'Banner',
            props: {
              id: `${k}-banner`,
              title: f.tagline,
              subtitle: `Ласкаво просимо до магазину «${f.name}»`,
              ctaLabel: 'До каталогу',
              ctaHref: '/catalog',
            },
          },
          { type: 'ProductGrid', props: { id: `${k}-grid`, collectionId: 'col-demo', limit: 4, columns: 4 } },
          footer(f, k),
        ],
      };
    case 'catalog':
      return {
        root: { props: { title: `${f.name} — каталог` } },
        content: [
          ...chrome(f, k),
          { type: 'RichText', props: { id: `${k}-text`, heading: 'Каталог', body: `Увесь асортимент «${f.name}».` } },
          { type: 'ProductGrid', props: { id: `${k}-grid`, collectionId: 'col-demo', limit: 24, columns: 3 } },
          footer(f, k),
        ],
      };
    case 'about':
      return {
        root: { props: { title: `${f.name} — про нас` } },
        content: [
          ...chrome(f, k),
          { type: 'RichText', props: { id: `${k}-text`, heading: 'Про нас', body: `${f.tagline}.\n\nМи працюємо для вас щодня.` } },
          {
            type: 'Faq',
            props: { id: `${k}-faq`, items: [{ question: 'Як замовити?', answer: 'Додайте товар у кошик.' }] },
          },
          footer(f, k),
        ],
      };
    case 'contact':
      return {
        root: { props: { title: `${f.name} — контакти` } },
        content: [
          ...chrome(f, k),
          { type: 'ContactForm', props: { id: `${k}-form`, title: `Напишіть до «${f.name}»`, submitLabel: 'Надіслати' } },
          footer(f, k),
        ],
      };
  }
}

export function seedState(): State {
  const createdAt = new Date().toISOString();
  const state: State = { stores: {}, pages: {}, versions: {}, products: [] };
  for (const f of FLAVORS) {
    state.stores[f.id] = {
      id: f.id,
      tenantId: f.tenantId,
      name: f.name,
      isTemplate: f.isTemplate,
      subdomain: f.isTemplate ? '' : f.id,
      theme: { primary: f.primary },
      locales: [LOCALE],
      collectionId: 'col-demo',
      updatedAt: createdAt,
      updatedBy: SEED_ACTOR,
      draftChangedAt: createdAt,
    };
    for (const slug of PAGE_SLUGS) {
      state.pages[pageKey(f.id, slug, LOCALE)] = [
        {
          id: crypto.randomUUID(),
          storeId: f.id,
          slug,
          locale: LOCALE,
          data: pageFor(f, slug),
          source: f.isTemplate ? 'template' : 'editor',
          createdAt,
        },
      ];
    }
    state.versions[f.id] = { list: [], currentId: null };
  }
  for (let i = 1; i <= 24; i++) {
    state.products.push({
      id: `p-${i}`,
      collectionId: 'col-demo',
      name: `Товар ${i}`,
      price: 100 + i * 25,
      imageUrl: `https://picsum.photos/seed/p${i}/400/400`,
    });
  }
  for (const f of FLAVORS) {
    if (f.isTemplate) continue;
    const id = crypto.randomUUID();
    state.versions[f.id] = {
      currentId: id,
      list: [
        {
          id,
          storeId: f.id,
          number: 1,
          createdAt,
          createdBy: SEED_ACTOR,
          theme: { ...state.stores[f.id]!.theme },
          pages: PAGE_SLUGS.map((slug) => ({ slug, locale: LOCALE, data: pageFor(f, slug) })),
        },
      ],
    };
  }
  return state;
}
