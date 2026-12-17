import type { PageData } from '@msf/block-schema';
import type { Job, JobInput, StepName } from './jobs';
import { MOCK_CATALOGS, mockProducts } from './mock-catalogs';
import { publishRun } from './runs';
import { defaultSettings } from './settings-rules';
import { SHOP_PRODUCT_LIST_STYLE, themeFromPrimary, walkNodes } from '@msf/block-schema';
import { siteFooter, siteHeader } from './layout';
import { contactForm, hero, infoSections, textSection } from './content-blocks';
import type {
  Catalog,
  MigrateStepName,
  Product,
  ProductPrice,
  StoreProduct,
  FormSubmission,
  Order,
  PublishVersion,
  Revision,
  RunRecord,
  ServeType,
  Store,
  Tier,
} from './types';
import { PLATFORM_TENANT } from './types';

/** A ProductList with every field the schema fills in, so a page published from it reads back unchanged. */
export const productList = (id: string, over: Record<string, unknown> = {}) => ({
  type: 'ProductList' as const,
  props: { id, source: 'all', search: false, sort: false, pagination: false, loadMore: false, pageSize: 12, showSummary: false, layout: 'grid', columns: 4, ...over },
});

/** A ProductList of a shop page: three columns, centred, at most 1440px wide. */
export const shopProductList = (id: string, over: Record<string, unknown> = {}) => productList(id, { ...structuredClone(SHOP_PRODUCT_LIST_STYLE), ...over });

export interface State {
  stores: Record<string, Store>;
  pages: Record<string, Revision[]>;
  /** Page keys removed from the draft; their revisions stay in `pages`. */
  deletedPages: Record<string, true>;
  versions: Record<string, { list: PublishVersion[]; currentId: string | null }>;
  products: Product[];
  catalogs: Catalog[];
  /** By store id. */
  storeProducts: Record<string, StoreProduct[]>;
  /** Ids of deleted products by store id, with their last name; never given to another product. */
  retiredProducts: Record<string, Record<string, string>>;
  /** Prices that sites set; a product without one shows the platform's. */
  productPrices: ProductPrice[];
  orders: Order[];
  formSubmissions: FormSubmission[];
  runs: Record<string, RunRecord>;
}

export const pageKey = (storeId: string, slug: string, locale: string) => `${storeId}\u0000${slug}\u0000${locale}`;

export const SEED_CATALOGS: readonly Catalog[] = MOCK_CATALOGS;

const LOCALE = 'uk';
export const SEED_ACTOR = 'seed';
type Slug = 'home' | 'catalog' | 'about' | 'contact' | 'services' | 'delivery';

/** Which pages a seeded store or template has and how they are built. */
type Layout = 'shop' | 'business' | 'landing' | 'empty' | 'blog' | 'event';

const LAYOUT_PAGES: Record<Layout, readonly Slug[]> = {
  shop: ['home', 'catalog', 'about', 'contact'],
  business: ['home', 'services', 'contact'],
  landing: ['home'],
  empty: ['home'],
  blog: ['home', 'contact'],
  event: ['home', 'contact'],
};

/** Templates start with the minimal page set; the demo sites keep their richer one. */
const TEMPLATE_PAGES: Partial<Record<Layout, readonly Slug[]>> = {
  shop: ['home', 'delivery', 'contact'],
  business: ['home', 'about', 'contact'],
};

const pagesOf = (f: Flavor): readonly Slug[] => (f.isTemplate ? TEMPLATE_PAGES[f.layout] : undefined) ?? LAYOUT_PAGES[f.layout];

export const templateSlugs = (id: string): readonly Slug[] => {
  const flavor = FLAVORS.find((f) => f.id === id && f.isTemplate);
  return flavor ? pagesOf(flavor) : [];
};

const SERVE_TYPE: Record<Layout, ServeType> = { shop: 'dynamic', business: 'static', landing: 'static', empty: 'static', blog: 'dynamic', event: 'dynamic' };

interface Flavor {
  id: string;
  tenantId: string;
  name: string;
  isTemplate: boolean;
  layout: Layout;
  primary: string;
  tagline: string;
}

const FLAVORS: Flavor[] = [
  { id: 'store-a', tenantId: 'tenant-a', name: 'Магазин A', isTemplate: false, layout: 'shop', primary: '#2563eb', tagline: 'Одяг для щоденного життя' },
  { id: 'store-b1', tenantId: 'tenant-b', name: 'Магазин B1', isTemplate: false, layout: 'shop', primary: '#059669', tagline: 'Свіжі продукти щодня' },
  { id: 'store-b2', tenantId: 'tenant-b', name: 'Магазин B2', isTemplate: false, layout: 'shop', primary: '#dc2626', tagline: 'Подарунки на будь-яку нагоду' },
  { id: 'store-b3', tenantId: 'tenant-b', name: 'Магазин B3', isTemplate: false, layout: 'shop', primary: '#0891b2', tagline: 'Усе для дому' },
  { id: 'site-b4', tenantId: 'tenant-b', name: 'Сайт-візитка', isTemplate: false, layout: 'business', primary: '#0f766e', tagline: 'Бухгалтерія та консалтинг для малого бізнесу' },
  { id: 'tpl-fashion', tenantId: PLATFORM_TENANT, name: 'Мода', isTemplate: true, layout: 'shop', primary: '#7c3aed', tagline: 'Нова колекція вже тут' },
  { id: 'tpl-grocery', tenantId: PLATFORM_TENANT, name: 'Бакалія', isTemplate: true, layout: 'shop', primary: '#ea580c', tagline: 'Усе для вашої кухні' },
  { id: 'tpl-business', tenantId: PLATFORM_TENANT, name: 'Бізнес та послуги', isTemplate: true, layout: 'business', primary: '#0f766e', tagline: 'Професійні послуги для вашого бізнесу' },
  { id: 'tpl-landing', tenantId: PLATFORM_TENANT, name: 'Лендінг', isTemplate: true, layout: 'landing', primary: '#db2777', tagline: 'Запуск уже скоро' },
  { id: 'tpl-empty', tenantId: PLATFORM_TENANT, name: 'Порожній сайт', isTemplate: true, layout: 'empty', primary: '#475569', tagline: 'Ваш новий сайт' },
  { id: 'tpl-blog', tenantId: PLATFORM_TENANT, name: 'Блог', isTemplate: true, layout: 'blog', primary: '#b45309', tagline: 'Нотатки та історії' },
  { id: 'tpl-event', tenantId: PLATFORM_TENANT, name: 'Подія', isTemplate: true, layout: 'event', primary: '#be185d', tagline: 'Зустріч, яку не варто пропустити' },
];

const GROCERY_SHOPS = new Set(['store-b1', 'store-b2', 'store-b3', 'tpl-grocery']);

const shopCatalog = (f: Flavor) => (GROCERY_SHOPS.has(f.id) ? 'col-grocery' : 'col-merch');

export const seedCatalogOf = (storeId: string): string | undefined => {
  const flavor = FLAVORS.find((f) => f.id === storeId && f.layout === 'shop');
  return flavor && shopCatalog(flavor);
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

interface History {
  owner: string;
  templateId: string;
  /** Ms before seeding when the provisioning job started. */
  provisionedAgo: number;
  /** Set when the provisioning job is seeded as failed at this step: the store exists without a domain or versions. */
  failedAt?: StepName;
  /** Ms before seeding of each publish after the job's own; the job's publish is version 1. */
  publishesAgo: number[];
  /** Live version number when it is not the newest, as after a rollback. */
  liveNumber?: number;
  /** Ms before seeding of the last change: a draft change when newer than the live version, otherwise a rollback or a domain change. */
  changedAgo?: number;
  draftChangedAgo?: number;
  /** A done move off the shared tier, started this many ms before seeding. */
  migration?: { ago: number; to: Tier };
  /** Owner's edits after provisioning: each sets props of one block and is in every version published after it. */
  edits?: PageEdit[];
}

interface PageEdit {
  slug: Slug;
  ago: number;
  /** Block id without the `<slug>-` prefix. */
  block: string;
  props: Record<string, unknown>;
}

const HISTORY: Record<string, History> = {
  'store-a': { owner: 'user-a', templateId: 'tpl-fashion', provisionedAgo: 6 * DAY, publishesAgo: [4 * DAY, 1 * DAY] },
  'store-b1': {
    owner: 'user-b',
    templateId: 'tpl-grocery',
    provisionedAgo: 4 * DAY,
    publishesAgo: [3 * DAY, 2 * DAY, 2 * HOUR],
    changedAgo: 5 * MIN,
    draftChangedAgo: 5 * MIN,
    migration: { ago: 2.5 * DAY, to: 'dedicated' },
    edits: [
      { slug: 'catalog', ago: 2.5 * DAY, block: 'text-text-1', props: { text: 'Сезонні овочі та фрукти: нові надходження щотижня.' } },
      { slug: 'home', ago: 5 * MIN, block: 'banner-subtitle', props: { text: 'Знижка 10% на перше замовлення' } },
    ],
  },
  'store-b2': {
    owner: 'user-b',
    templateId: 'tpl-fashion',
    provisionedAgo: 3 * DAY,
    publishesAgo: [2 * DAY],
    liveNumber: 1,
    changedAgo: 1 * DAY,
    edits: [{ slug: 'home', ago: 1.5 * DAY, block: 'banner-subtitle', props: { text: 'Подарунки до свят зі знижкою' } }],
  },
  'store-b3': {
    owner: 'user-b',
    templateId: 'tpl-grocery',
    provisionedAgo: 30 * MIN,
    failedAt: 'assign_subdomain',
    publishesAgo: [],
  },
  'site-b4': {
    owner: 'user-b',
    templateId: 'tpl-business',
    provisionedAgo: 2 * DAY,
    publishesAgo: [1 * DAY],
    edits: [{ slug: 'home', ago: 1.5 * DAY, block: 'text-text-1', props: { text: 'Ведемо облік для 40 компаній Києва з 2015 року.' } }],
  },
};

/** Step durations of a seeded provisioning job, in ms, in step order. */
const STEP_MS: Record<StepName, number> = { create_store: 4_000, clone_pages: 41_000, assign_subdomain: 130_000, publish: 6_000 };
const STEPS: StepName[] = ['create_store', 'clone_pages', 'assign_subdomain', 'publish'];

const MIGRATE_STEP_MS: Record<MigrateStepName, number> = { prepare_pool: 20_000, switch_routing: 5_000, release_pool: 10_000 };
const MIGRATE_STEPS: MigrateStepName[] = ['prepare_pool', 'switch_routing', 'release_pool'];

export const seedVersionId = (storeId: string, n: number) => `${storeId}-v${n}`;

const iso = (now: number, ago: number) => new Date(now - ago).toISOString();
const provisionRunId = (storeId: string) => `seed-run-${storeId}-1`;
const migrateRunId = (storeId: string) => `seed-run-${storeId}-migrate`;

/** When each step of a store's seeded job starts and ends, and where it stops if it fails. */
function jobTimeline(h: History, now: number) {
  let t = now - h.provisionedAgo;
  const steps: Job['steps'] = [];
  for (const name of STEPS) {
    const failed = h.failedAt === name;
    const reached = !h.failedAt || STEPS.indexOf(name) <= STEPS.indexOf(h.failedAt);
    if (!reached) {
      steps.push({ name, status: 'pending' });
      continue;
    }
    const startedAt = new Date(t).toISOString();
    t += failed ? 65_000 : STEP_MS[name];
    steps.push({
      name,
      status: failed ? 'failed' : 'done',
      startedAt,
      finishedAt: new Date(t).toISOString(),
      ...(failed ? { error: 'DNS не відповів вчасно' } : {}),
    });
  }
  return { steps, finishedAt: new Date(t).toISOString(), failed: Boolean(h.failedAt) };
}

function migrationTimeline(ago: number, now: number) {
  let t = now - ago;
  const steps: Job['steps'] = MIGRATE_STEPS.map((name) => {
    const startedAt = new Date(t).toISOString();
    t += MIGRATE_STEP_MS[name];
    return { name, status: 'done', startedAt, finishedAt: new Date(t).toISOString() };
  });
  return { steps, finishedAt: new Date(t).toISOString() };
}

const NAV: Record<Layout, { label: string; href: string }[]> = {
  shop: [
    { label: 'Головна', href: '/' },
    { label: 'Каталог', href: '/catalog' },
    { label: 'Про нас', href: '/about' },
    { label: 'Контакти', href: '/contact' },
  ],
  business: [
    { label: 'Головна', href: '/' },
    { label: 'Послуги', href: '/services' },
    { label: 'Контакти', href: '/contact' },
  ],
  landing: [],
  empty: [],
  blog: [
    { label: 'Головна', href: '/' },
    { label: 'Контакти', href: '/contact' },
  ],
  event: [
    { label: 'Головна', href: '/' },
    { label: 'Контакти', href: '/contact' },
  ],
};

const TEMPLATE_NAV: Partial<Record<Layout, { label: string; href: string }[]>> = {
  shop: [
    { label: 'Головна', href: '/' },
    { label: 'Доставка та оплата', href: '/delivery' },
    { label: 'Контакти', href: '/contact' },
  ],
  business: [
    { label: 'Головна', href: '/' },
    { label: 'Про нас', href: '/about' },
    { label: 'Контакти', href: '/contact' },
  ],
};

const header = (f: Flavor, _key: string) => siteHeader((f.isTemplate ? TEMPLATE_NAV[f.layout] : undefined) ?? NAV[f.layout], { showCart: f.layout === 'shop' });

const footer = (f: Flavor, _key: string) => siteFooter(`© 2026 ${f.name}`, (f.isTemplate ? TEMPLATE_NAV[f.layout] : undefined) ?? NAV[f.layout], false, { columnTitle: 'Сторінки' });  // uk-input

/** The page as it was at `at`, with the edits made by then. */
function pageAt(f: Flavor, h: History | undefined, slug: Slug, now: number, at: string): PageData {
  const data = pageFor(f, slug);
  for (const e of h?.edits ?? []) {
    if (e.slug !== slug || iso(now, e.ago) > at) continue;
    let found = false;
    walkNodes(data.content, (node) => {
      if (node.props.id !== `${slug}-${e.block}`) return;
      Object.assign(node.props, e.props);
      found = true;
    });
    if (!found) throw new Error(`The seed edit of ${slug} names no block ${e.block}`);
  }
  return data;
}

function pageFor(f: Flavor, slug: Slug): PageData {
  switch (f.layout) {
    case 'shop':
      return shopPage(f, slug);
    case 'business':
      return businessPage(f, slug);
    case 'blog':
    case 'event':
      return contentPage(f, slug);
    case 'landing':
      return landingPage(f);
    case 'empty':
      return { root: { props: { title: f.name } }, content: [] };
  }
}

function shopPage(f: Flavor, slug: Slug): PageData {
  const k = slug;
  switch (slug) {
    case 'home':
      return {
        root: { props: { title: `${f.name} — головна` } },
        content: [
          header(f, k),
          hero(`${k}-banner`, f.tagline, `Ласкаво просимо до магазину «${f.name}»`, { label: f.isTemplate ? 'Доставка та оплата' : 'До каталогу', href: f.isTemplate ? '/delivery' : '/catalog' }),
          shopProductList(`${k}-grid`, { loadMore: true, pageSize: 6 }),
          footer(f, k),
        ],
      };
    case 'catalog':
      return {
        root: { props: { title: `${f.name} — каталог` } },
        content: [
          header(f, k),
          textSection(`${k}-text`, 'Каталог', `Увесь асортимент «${f.name}».`),
          shopProductList(`${k}-grid`, { search: true, sort: true, pagination: true }),
          footer(f, k),
        ],
      };
    case 'about':
      return {
        root: { props: { title: `${f.name} — про нас` } },
        content: [
          header(f, k),
          textSection(`${k}-text`, 'Про нас', `${f.tagline}.\n\nМи працюємо для вас щодня.`),
          {
            type: 'Accordion',
            props: { id: `${k}-faq`, allowMultiple: false, items: [{ question: 'Як замовити?', answer: 'Додайте товар у кошик.' }] },
          },
          footer(f, k),
        ],
      };
    case 'contact':
      return contactPage(f);
    case 'delivery':
      return deliveryData(f.name, { header: [header(f, k)], footer: [footer(f, k)] });
    case 'services':
      throw new Error('A shop has no services page');
  }
}

function businessPage(f: Flavor, slug: Slug): PageData {
  const k = slug;
  switch (slug) {
    case 'home':
      return {
        root: { props: { title: `${f.name} — головна` } },
        content: [
          header(f, k),
          hero(`${k}-banner`, f.tagline, `Ласкаво просимо на сайт «${f.name}»`, { label: f.isTemplate ? 'Про нас' : 'Наші послуги', href: f.isTemplate ? '/about' : '/services' }),
          textSection(`${k}-text`, 'Чому ми', 'Досвідчена команда, прозорі ціни та відповідь у день звернення.'),
          footer(f, k),
        ],
      };
    case 'services':
      return {
        root: { props: { title: `${f.name} — послуги` } },
        content: [
          header(f, k),
          textSection(`${k}-text`, 'Послуги', 'Консультації, супровід і звітність під ключ.'),
          {
            type: 'Accordion',
            props: { id: `${k}-faq`, allowMultiple: false, items: [{ question: 'Скільки коштує?', answer: 'Ціну називаємо після короткої розмови.' }] },
          },
          footer(f, k),
        ],
      };
    case 'about':
      return {
        root: { props: { title: `${f.name} — про нас` } },
        content: [
          header(f, k),
          textSection(`${k}-text`, 'Про нас', `${f.tagline}.\n\nРозкажіть про свою команду та досвід.`),
          footer(f, k),
        ],
      };
    case 'contact':
      return contactPage(f);
    default:
      throw new Error(`A business site has no ${slug} page`);
  }
}

function landingPage(f: Flavor): PageData {
  const k = 'home';
  return {
    root: { props: { title: f.name } },
    content: [
      header(f, k),
      hero(`${k}-banner`, f.tagline, 'Скоро запуск — слідкуйте за новинами'),
      textSection(`${k}-text`, 'Що на вас чекає', 'Коротко про продукт, його переваги та дату запуску.'),
      { type: 'Accordion', props: { id: `${k}-faq`, allowMultiple: false, items: [{ question: 'Коли запуск?', answer: 'Дату оголосимо в розсилці.' }] } },
      footer(f, k),
    ],
  };
}

function contentPage(f: Flavor, slug: Slug): PageData {
  if (slug === 'contact') return contactPage(f);
  const k = 'home';
  return {
    root: { props: { title: f.name } },
    content: [
      header(f, k),
      hero(`${k}-banner`, f.tagline, f.name, { label: 'Контакти', href: '/contact' }),
      textSection(`${k}-text`, f.name, f.layout === 'blog' ? 'Тут з’являтимуться нові статті.' : 'Дата, місце та програма заходу.'),
      footer(f, k),
    ],
  };
}

/** The header and footer blocks a page is wrapped in; empty for a site that has none. */
export interface PageFrame {
  header: PageData['content'];
  footer: PageData['content'];
}

export function contactData(name: string, frame: PageFrame): PageData {
  return {
    root: { props: { title: `${name} — контакти` } },
    content: [
      ...frame.header,
      infoSections('contact-text', `Напишіть до «${name}»`, [
        {
          heading: 'Як з нами звʼязатися',
          paragraphs: [
            'Ми раді відповісти на запитання про товари, замовлення та доставку. Скористайтеся формою нижче або напишіть чи зателефонуйте нам.',
            'Телефон: +380 00 000 00 00',
            'Email: hello@example.com',
          ],
        },
        {
          heading: 'Години роботи',
          paragraphs: ['[Пн–Пт, 9:00–18:00]', 'Повідомлення, надіслані поза робочим часом, ми опрацюємо наступного робочого дня.'],
        },
        {
          heading: 'Адреса',
          paragraphs: ['[Ваша адреса: місто, вулиця, будинок]'],
        },
        {
          heading: 'Як швидко ми відповідаємо',
          paragraphs: ['Зазвичай відповідаємо протягом одного робочого дня. Якщо питання про замовлення, вкажіть його номер.'],
        },
      ]),
      contactForm('contact', {
        heading: 'Залиште повідомлення',
        intro: 'Ми відповімо протягом дня.',
        name: 'Ваше імʼя',
        email: 'Ваш email',
        message: 'Повідомлення',
        consent: 'Погоджуюсь, щоб зі мною звʼязалися щодо звернення',
        send: 'Надіслати',
        formName: 'Контакти',
      }),
      ...frame.footer,
    ],
  };
}

/** `withReturnsPage`: the site has a Returns page to point to (shops do, the plain templates do not). */
export function deliveryData(name: string, frame: PageFrame, withReturnsPage = false): PageData {
  return {
    root: { props: { title: `${name} — доставка та оплата` } },
    content: [
      ...frame.header,
      infoSections('delivery-text', 'Доставка та оплата', [
        {
          heading: 'Способи доставки',
          paragraphs: [
            'Доставляємо по всій Україні службою доставки або самовивозом. Спосіб доставки ви обираєте під час оформлення замовлення.',
            '[Назва служби доставки та пункти самовивозу]',
          ],
        },
        {
          heading: 'Терміни',
          paragraphs: ['Зазвичай доставка займає 1–3 дні після підтвердження замовлення. Терміни орієнтовні та залежать від міста.'],
        },
        {
          heading: 'Вартість доставки',
          paragraphs: ['Вартість доставки показуємо під час оформлення замовлення, перед оплатою. [Безкоштовна доставка від ... грн]'],
        },
        {
          heading: 'Способи оплати',
          paragraphs: ['Оплата карткою онлайн або під час отримання замовлення.'],
        },
        {
          heading: 'Відстеження замовлення',
          paragraphs: ['Після оформлення ви отримаєте сторінку замовлення, де видно його статус. Якщо питання, звертайтеся до нас.'],
          link: { text: 'Контакти', href: '/contact' },
        },
        {
          heading: 'Повернення',
          paragraphs: ['Товар можна повернути протягом 14 днів після отримання. Докладніше на сторінці повернення.'],
          ...(withReturnsPage ? { link: { text: 'Повернення та відшкодування', href: '/returns' } } : {}),
        },
      ]),
      ...frame.footer,
    ],
  };
}

function contactPage(f: Flavor): PageData {
  return contactData(f.name, { header: [header(f, 'contact')], footer: [footer(f, 'contact')] });
}

export function seedState(now = Date.now()): State {
  const state: State = {
    stores: {},
    pages: {},
    deletedPages: {},
    versions: {},
    products: [],
    catalogs: SEED_CATALOGS.map((c) => ({ ...c })),
    storeProducts: {},
    retiredProducts: {},
    productPrices: [],
    orders: [],
    formSubmissions: [],
    runs: {},
  };
  for (const f of FLAVORS) {
    const h = HISTORY[f.id];
    const createdAt = h ? iso(now, h.provisionedAgo) : iso(now, 30 * DAY);
    const timeline = h ? jobTimeline(h, now) : undefined;
    const versionTimes = h && !h.failedAt ? [timeline!.finishedAt, ...h.publishesAgo.map((ago) => iso(now, ago))] : [];
    const lastVersionAt = versionTimes.at(-1);
    const updatedAt = h?.changedAgo !== undefined ? iso(now, h.changedAgo) : (lastVersionAt ?? timeline?.finishedAt ?? createdAt);
    state.stores[f.id] = {
      id: f.id,
      tenantId: f.tenantId,
      name: f.name,
      isTemplate: f.isTemplate,
      subdomain: f.isTemplate || h?.failedAt ? '' : f.id,
      theme: themeFromPrimary(f.primary),
      settings: defaultSettings(),
      locales: [LOCALE],
      shopEnabled: f.layout === 'shop',
      supportsShop: f.layout === 'shop',
      serveType: SERVE_TYPE[f.layout],
      tier: h?.migration?.to ?? 'shared',
      updatedAt,
      updatedBy: h?.owner ?? SEED_ACTOR,
      draftChangedAt: h?.draftChangedAgo !== undefined ? iso(now, h.draftChangedAgo) : (lastVersionAt ?? createdAt),
    };
    // Only the shop layouts sell; each starts with one imported catalog.
    if (f.layout === 'shop') {
      state.storeProducts[f.id] = mockProducts(shopCatalog(f)).map((p) => ({ id: p.id, storeId: f.id, platformProductId: p.id, hidden: false }));
    }
    const author = h?.owner ?? SEED_ACTOR;
    for (const slug of pagesOf(f)) {
      const times = [createdAt, ...(h?.edits ?? []).filter((e) => e.slug === slug).map((e) => iso(now, e.ago))];
      state.pages[pageKey(f.id, slug, LOCALE)] = times.sort().map((at, i) => ({
        id: crypto.randomUUID(),
        storeId: f.id,
        slug,
        locale: LOCALE,
        number: i + 1,
        status: 'draft',
        data: pageAt(f, h, slug, now, at),
        source: f.isTemplate ? 'template' : 'editor',
        createdAt: at,
        createdBy: author,
      }));
    }
    const list: PublishVersion[] = versionTimes.map((at, i) => ({
      id: seedVersionId(f.id, i + 1),
      storeId: f.id,
      number: i + 1,
      createdAt: at,
      createdBy: h!.owner,
      theme: themeFromPrimary(f.primary),
      settings: defaultSettings(),
      pages: pagesOf(f).map((slug) => ({ slug, locale: LOCALE, data: pageAt(f, h, slug, now, at) })),
    }));
    const live = list.find((v) => v.number === h?.liveNumber) ?? list.at(-1);
    state.versions[f.id] = { list, currentId: live?.id ?? null };
    if (h) seedRuns(state, f, h, now, list);
  }
  state.products.push(...MOCK_CATALOGS.flatMap((c) => mockProducts(c.id)));
  return state;
}

/** The same timeline as the versions: the provisioning attempt, each later publish and a rollback to the live version. */
function seedRuns(state: State, f: Flavor, h: History, now: number, list: PublishVersion[]) {
  const { steps, finishedAt, failed } = jobTimeline(h, now);
  const provision: RunRecord = {
    id: provisionRunId(f.id),
    tenantId: f.tenantId,
    storeId: f.id,
    kind: 'provision',
    status: failed ? 'failed' : 'done',
    attempt: 1,
    jobId: `seed-job-${f.id}`,
    ...(failed ? {} : { versionId: seedVersionId(f.id, 1) }),
    createdAt: iso(now, h.provisionedAgo),
    createdBy: h.owner,
    finishedAt,
    steps,
  };
  const runs = [
    provision,
    ...list
      .slice(1)
      .map((v) =>
        publishRun(f.tenantId, f.id, 'publish', h.owner, v.createdAt, { versionId: v.id }, `seed-run-${v.id}`),
      ),
  ];
  const newest = list.at(-1);
  if (h.liveNumber !== undefined && h.changedAgo !== undefined && newest) {
    const target = seedVersionId(f.id, h.liveNumber);
    const rollback = { versionId: target, fromVersionId: newest.id };
    const at = iso(now, h.changedAgo);
    runs.push(publishRun(f.tenantId, f.id, 'rollback', h.owner, at, rollback, `seed-run-${f.id}-rollback`));
  }
  if (h.migration) {
    const { steps: migrateSteps, finishedAt: migratedAt } = migrationTimeline(h.migration.ago, now);
    runs.push({
      id: migrateRunId(f.id),
      tenantId: f.tenantId,
      storeId: f.id,
      kind: 'migrate',
      status: 'done',
      attempt: 1,
      jobId: `seed-job-${f.id}-migrate`,
      tier: { from: 'shared', to: h.migration.to },
      createdAt: iso(now, h.migration.ago),
      createdBy: h.owner,
      finishedAt: migratedAt,
      steps: migrateSteps,
    });
  }
  for (const r of runs) state.runs[r.id] = r;
}

export interface SeedJob {
  job: Job;
  /** The journal run that records this job's attempt. */
  runId: string;
  input: Pick<JobInput, 'name' | 'subdomain' | 'templateId'> | { from: Tier; tier: Tier };
}

/** The provisioning and migration jobs behind the seeded runs; `now` must match the one given to `seedState`. */
export function seedJobs(now = Date.now()): SeedJob[] {
  return FLAVORS.flatMap((f) => {
    const h = HISTORY[f.id];
    if (!h) return [];
    const { steps, finishedAt, failed } = jobTimeline(h, now);
    return [
      {
        job: {
          id: `seed-job-${f.id}`,
          kind: 'provision',
          tenantId: f.tenantId,
          storeId: f.id,
          status: failed ? 'failed' : 'done',
          createdAt: iso(now, h.provisionedAgo),
          createdBy: h.owner,
          finishedAt,
          ...(failed ? {} : { versionId: seedVersionId(f.id, 1) }),
          steps,
        },
        input: { name: f.name, subdomain: f.id, templateId: h.templateId },
        runId: provisionRunId(f.id),
      },
      ...(h.migration ? [migrateJob(f, h, h.migration, now)] : []),
    ];
  });
}

function migrateJob(f: Flavor, h: History, migration: NonNullable<History['migration']>, now: number): SeedJob {
  const { steps, finishedAt } = migrationTimeline(migration.ago, now);
  return {
    job: {
      id: `seed-job-${f.id}-migrate`,
      kind: 'migrate',
      tenantId: f.tenantId,
      storeId: f.id,
      status: 'done',
      createdAt: iso(now, migration.ago),
      createdBy: h.owner,
      finishedAt,
      steps,
    },
    input: { from: 'shared', tier: migration.to },
    runId: migrateRunId(f.id),
  };
}
