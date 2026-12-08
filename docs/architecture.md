# Multi-storefront: архітектура

Статус на 2026-12-08. Код PoC: тека `poc/` цього репозиторію, гілка `feat/sites`, коміт `71a83a8`. Адмінка: low-code сторінки Meta4 у репозиторії `fest/meta4-storefront-poc`, локальна гілка `storefront-poc-sites`, коміт `e5e560606` (не запушено). Рішення мають свої [ADR](decisions/); відкриті питання в [§10](#10-рішення).

Кожен розділ розводить **збудовано в PoC** (перевірено на коді цього коміту) і **ціль** (напрям, ще не збудовано). Усе, що не збудовано, зведено в [§11](#11-не-збудовано-і-наступні-кроки).

## 1. Огляд і компоненти

### Мета

Тенант Meta4 реєструється і без участі розробників отримує вебсайт: магазин або простий сайт.

1. Тенант реєструється; йому розгортаються застосунки **CMS, OMS, CRM** у Meta4.
2. Вибирає **колекцію товарів** (з OMS).
3. Вводить **домен** (DNS).
4. Вибирає **шаблон** сайту зі списку.
5. Доопрацьовує сторінки в **редакторі**, або завантажує дизайн і **агент генерує** сторінки з наявних блоків.
6. Публікує. Магазин приймає замовлення, OMS їх обробляє.

Не цілі першої версії: власний платіжний провайдер, маркетплейс між тенантами, мобільні застосунки, нові блоки, згенеровані агентом.

### Дві площини (ціль)

Meta4 це SPA за логіном. Сайт це публічна сторінка з SEO, кешем і багатьма доменами. Тому дві площини:

```mermaid
flowchart LR
  subgraph admin["Площина керування (Meta4)"]
    shell[shell]
    cms[storefront: low-code сторінки<br/>+ remote storefront-cms]
    oms[remote storefront-oms]
    shell --> cms & oms
  end
  subgraph svc["Сервіси"]
    orch[оркестратор задач<br/>кроки, статуси, повтор, відкат]
    pub[публікація<br/>знімки, інвалідація]
    agent[meta4agent<br/>генерація сторінок]
    dns[домени + TLS]
  end
  subgraph data["Дані"]
    hasura[(Hasura/Postgres:<br/>тенанти, магазини, сторінки,<br/>ревізії, запуски, медіа, OMS)]
    media[(GCS + CDN)]
  end
  subgraph delivery["Площина доставки"]
    edge[CDN / edge]
    sf[storefront runtime<br/>Next.js, Host → магазин]
    editor["/_editor (Puck)<br/>iframe у Meta4"]
  end
  member([Член тенанта]) --> shell
  cms -. iframe .-> editor
  buyer([Покупець]) --> edge --> sf
  cms --> orch & agent
  orch --> hasura & dns
  editor --> hasura
  agent --> hasura
  pub --> hasura
  sf --> hasura & media
```

- **Площина керування**: лише автентифіковані члени тенанта.
- **Площина доставки**: публічна, читає лише опубліковані дані свого магазину.
- Сторінки редагуються як чернетки; публікація створює незмінний знімок; сайт читає знімок.

### Що є в PoC

| Компонент | Де | Що робить |
| --- | --- | --- |
| `@poc/block-schema` | `poc/packages/block-schema` | Схема 7 блоків (Banner, ContactForm, Faq, Footer, Header, ProductGrid, RichText) на zod, `validatePage`, JSON Schema для агента. Без React і Next |
| `@poc/blocks` | `poc/packages/blocks` | React-компоненти блоків (CSS Modules, Base UI для Faq і ContactForm) і `buildPuckConfig` з JSON Schema |
| `@poc/data` | `poc/packages/data` | Мок-шар даних за інтерфейсом `DataStore` (JSON-файл), задачі (`JobsApi`), журнал запусків, seed |
| `@poc/storefront` | `poc/apps/storefront` | Next.js 16.5 / React 19.3: публічні сайти за `Host`, `/_editor` (Puck 0.24.2), `/_preview`, `/_blocks`, REST API, бенчмарк `/bench` |
| Low-code сторінки | Meta4, `apps/storefront-cms/lowcode` | Адмінка: сайти, задачі, сторінка сайту з вкладками, редактор в `Iframe` ([§7](#7-адмінка-low-code-сторінки-meta4)) |
| Remote `storefront-cms` | Meta4, `apps/storefront-cms` | React-remote з першої ітерації PoC; зараз з нього потрібні лише каталог блоків і сторінка агента |

### Інші системи

Довідки в [docs/reference/](reference/).

| Що | Де | Роль |
| --- | --- | --- |
| Meta4: shell + remotes (Nx, Module Federation), Host API, lowcode | `fest/meta4` | Площина керування ([meta4-reference.md](reference/meta4-reference.md)) |
| Meta4 backend: Hasura, security-service (JWT), tenant-manager, meta4agent | зовнішні сервіси | Тенанти, користувачі, права, агент |
| OMS Meta4 (Hasura: `pricing`, номенклатура, колекції, workgroup) | зовнішній сервіс | Каталог, ціни, замовлення; межі не досліджено (Q10) |
| Storefront-фронт `msf_pv` (Next.js 14, ~30 CMS-блоків) | `fest/mfe-related/msf_pv` | Фронт наявного клієнта ([storefront-frontend-reference.md](reference/storefront-frontend-reference.md)) |
| Strapi 5: Space → Project → контент | `fest/mfe-related/strapi` | Замінюється Hasura ([ADR 0002](decisions/0002-content-store.md)); до міграції обслуговує наявного клієнта ([strapi-reference.md](reference/strapi-reference.md)) |

## 2. Модель даних

### Збудовано в PoC

Типи в `poc/packages/data/src/types.ts`. API й дані кажуть `store`, інтерфейс каже «сайт».

| Сутність | Поля й правила |
| --- | --- |
| `Store` | `tenantId`, `name`, `isTemplate`, `subdomain` (порожній у шаблону й у магазину, чия задача впала до `assign_subdomain`), `theme` (CSS-змінні), `locales`, `collectionId`, `serveType` (`dynamic` / `static`), `tier` (`shared` / `dedicated`, статичний сайт завжди `shared`), `updatedAt`/`updatedBy`, `draftChangedAt` (остання зміна сторінок чи теми) |
| Шаблон | Той самий `Store` з `isTemplate: true` під тенантом `platform` (`PLATFORM_TENANT`). Створювати й зберігати шаблони може лише роль `platform` |
| `Revision` | Версія чернетки сторінки (`slug`, `locale`, `data` це Puck `Data`), `source`: `editor` / `agent_generated` / `template`. Чернетка це остання ревізія |
| `PublishVersion` | Незмінний знімок усіх сторінок і теми магазину; `number` іде від 1 на магазин. Поточна версія це вказівник `currentId`; відкат лише переставляє вказівник і номера не бере |
| `PageSummary.status` | Обчислюється порівнянням чернетки з поточною версією: `published`, `changed`, `new`, `removed` (ще в поточній версії, але видалена з чернетки). `version` це номер версії, з якої сторінка не змінювалась |
| `RunRecord` | Запис журналу запусків ([§3](#3-журнал-запусків-і-задачі)) |
| `Job` | Задача з кроками; живе окремо від стану ([§3](#3-журнал-запусків-і-задачі)) |
| `StoreSummary` | Для списку сайтів: `status` (`published` / `draft`), опублікована й чернеткова версія (`0.0.N`), `serveType`, `tier`, `profile` (похідний, [§4](#4-розміщення-tier-servetype-профілі-кеш)), `migratingTo` (рівень, куди йде активне переведення) |

Ізоляція: кожен метод `DataStore` приймає `tenantId` явно і перевіряє власника (`assertOwner`); чужий магазин дає `ForbiddenError` (403) без змін стану. Id від клієнта шукаються лише серед власних ключів обʼєкта (`own()` через `Object.hasOwn`), тож `__proto__` чи `constructor` не знаходять запис. Публічний сайт отримує `storeId` лише із зарезолвленого хоста, не з запиту.

Резолвінг хоста: `domains.resolve` шукає не-шаблонний магазин, у якого `<subdomain>.localhost` дорівнює хосту. Таблиці доменів немає; власних доменів теж.

Зберігання:

- Стан `State` (`stores`, `pages`, `versions`, `products`, `runs`) це один JSON-файл; задачі в сусідньому `<файл>.jobs.json`. Кожна операція перечитує файл і записує його атомарно (тимчасовий файл + rename).
- Файл використовується лише з `DATA_STATE_PATH` або під `next dev` (`poc/.data/state.json`); інакше стан у памʼяті процесу ([§8](#8-локальний-запуск)).
- `normalize()` дочитує старі файли: без `tier` → `shared`, без `serveType` → `dynamic`, без `runs` → запуски публікацій відновлюються з версій.
- Seed (`packages/data/src/seed.ts`, `seedState(now)`) генерується в коді, з історією відносно моменту запуску ([§8](#8-локальний-запуск)).

### Ціль: Hasura

Інтерфейс `DataStore` це контракт, який має реалізувати Hasura. Напрям мапінгу сутностей PoC на таблиці Hasura (дошки Hasura і Mapping) описано в артефакті [«MSF: структура даних»](https://claude.ai/artifact/KDMJaxd4TzKyouhPjQWTAm); обґрунтування й міграція зі Strapi в [ADR 0002](decisions/0002-content-store.md).

```mermaid
erDiagram
  TENANT ||--o{ STORE : has
  STORE ||--o{ DOMAIN : has
  STORE }o--|| TEMPLATE : "cloned from"
  STORE ||--o{ PAGE : has
  PAGE ||--o{ PAGE_REVISION : "source: editor / agent_generated / template"
  STORE ||--o{ PUBLISH_VERSION : "snapshots, current pointer"
  STORE ||--o{ RUN : "journal"
  STORE ||--o{ JOB : "provision / migrate / subdomain"
  STORE ||--o{ MEDIA : has
  STORE ||--o{ FORM : has
  STORE ||--o{ PRODUCT_COLLECTION_LINK : uses
```

`STORE` у цілі несе `tier` і `serve_type`; `page_revision.puck_data` це `jsonb`; `publish_version` незмінний; відкат вказує попередню версію. Товари, ціни, замовлення живуть в OMS (Q10). Права: рядки з `tenant_id`/`store_id`, права Hasura за JWT Meta4; публічна роль бачить лише опубліковане свого магазину.

## 3. Журнал запусків і задачі

### Збудовано в PoC

Журнал запусків (`state.runs`) це єдине джерело історії магазину. Задачі (`packages/data/src/jobs.ts`) виконують кроки і віддзеркалюють кожну спробу в запуск.

| Вид запуску (`RunKind`) | Звідки | Кроки |
| --- | --- | --- |
| `provision` | задача `POST /api/provision` | `create_store`, `clone_pages`, `assign_subdomain`, `publish` |
| `migrate` | задача `POST /api/stores/:id/migrate` | `prepare_pool`, `switch_routing`, `release_pool` |
| `subdomain` | задача `POST /api/stores/:id/subdomain` | `assign_subdomain`, `release_subdomain` |
| `publish` | `POST /api/stores/:id/publish` | один миттєвий крок `publish` |
| `rollback` | `POST /api/stores/:id/publish/:versionId/rollback` | один миттєвий крок `publish`; запуск несе цільову версію і `fromVersionId` |
| `convert` | `PATCH /api/stores/:id { serveType: 'dynamic' }` | один миттєвий крок `convert` |

Правила:

- Статуси задачі й запуску: `pending`, `running`, `done`, `failed`, `rolled_back`. Кроки: `pending`, `running`, `done`, `failed`, з часом і помилкою.
- Кроки ідемпотентні. Повтор (`POST /api/jobs/:id/retry`) створює новий запуск тієї ж задачі з `attempt` + 1; виконані кроки копіюються з первісним часом, невдала спроба лишається в історії. Повтор виконаної задачі повертає її як є, відкоченої дає 409. Якщо магазин зник поза задачею, `provision` починається спочатку, інші задачі дають 404.
- Відкат задачі (`POST /api/jobs/:id/rollback`) дозволено лише для `provision`: він видаляє магазин разом з його сторінками, версіями й запусками; задача лишається зі статусом `rolled_back`. `migrate` і `subdomain` відмовляють 409, як і задача в стані `running`.
- Одна активна задача на магазин: `migrate` і `subdomain` під замком магазину перевіряють, що в нього немає задачі `pending`/`running`, інакше 409. `DELETE /api/stores/:id` теж дає 409, поки задача йде.
- Задачі однієї задачі-id серіалізуються в межах процесу (ланцюг промісів), тож паралельні повтор і відкат не перемішують кроки. Між процесами файл задач працює за правилом «останній запис перемагає».
- Збій для тестів: поле `failAt` (назва кроку) у тілі запиту задачі, спрацьовує раз; приймається поза production або з `POC_ALLOW_FAIL_AT=1`.
- `POST /api/provision`, `.../migrate` і `.../subdomain` відповідають 202 лише після завершення задачі, тож відповідь уже містить кінцевий стан.

Історія: `toHistory` (`history.ts`) перетворює запуски на рядки з версіями `0.0.N` і позначає `live` лише в найновішого виконаного запуску, що поставив поточну версію (в інтерфейсі «Поточна версія»). `GET /api/stores/:id/history` дає історію одного магазину, `GET /api/runs` весь журнал тенанта з `storeId` і `jobId`.

### Ціль

Асинхронні задачі зі станом у базі й транзакціями (відповідь до завершення), спільний механізм для генерації агентом ([ADR 0003](decisions/0003-agent-page-generation.md)). Реєстр звʼязків тенант → магазини → `mplId` в OMS → колекція → домени (Q9). Зворотний шлях: тенант пішов, домен звільнений, дані вивантажені.

## 4. Розміщення: tier, serveType, профілі, кеш

Рішення й те, що не збудовано: [ADR 0004](decisions/0004-deployment-tiers.md).

### Збудовано в PoC

- **Рівень** `Store.tier` задають при створенні; змінює лише задача `migrate`, атомарно в кроці `switch_routing`. `prepare_pool` і `release_pool` нічого не роблять: пулів немає, усі магазини обслуговує один процес.
- **Тип обслуговування** `Store.serveType` береться з шаблону. Шаблони `tpl-fashion` і `tpl-grocery` динамічні, `tpl-business`, `tpl-landing`, `tpl-empty` статичні. Статичний сайт не може бути `dedicated` (400 при створенні, 409 на `migrate`). `PATCH /api/stores/:id { serveType: 'dynamic' }` робить статичний сайт магазином, лише в цей бік.
- **Профіль** `profileOf(store)`: `static-edge`, `dynamic-shared` або `dynamic-dedicated`; не зберігається.
- **Заголовки CDN.** `src/proxy.ts` після переписування публічного запиту ставить `Cache-Control` за профілем і `Cache-Tag: store:<id>` (`lib/cache-policy.ts`):

  | Профіль | `Cache-Control` |
  | --- | --- |
  | `static-edge` | `public, s-maxage=31536000, stale-while-revalidate=86400` |
  | `dynamic-shared`, `dynamic-dedicated` | `public, s-maxage=60, stale-while-revalidate=300` |

  Під `next dev` Next замінює `Cache-Control` на `no-store`; значення за профілем видно під `next start`. `/_editor`, `/_preview`, `/_blocks` завжди `no-store`.
- **Кеш Next.** Опублікована сторінка читається через `unstable_cache` з ключем `['published', storeId, slug, locale]` і тегами `store:<id>`, `page:<storeId>:<slug>` (`lib/cache.ts`, `lib/cache-keys.ts`). Інвалідується лише `store:<id>` через `revalidateTag('store:<id>', { expire: 0 })`: після публікації, відкату, `DELETE` магазину, переходу на `dynamic` і після кожної задачі (`lib/jobs-http.ts`). Тегу товару немає.
- Статичний сайт рендерить той самий Next; відрізняється лише політика кешу.

### Ціль

Справжні спільний і виділені пули з одного образа, маршрутизація за `Store.tier`, інвалідація між інстансами (спільний `cacheHandler` або розсилка), статичний експорт `static-edge` у бакет за CDN ([ADR 0004](decisions/0004-deployment-tiers.md)). Статично з кешем: контентні сторінки, категорії, картки товарів; динамічно: кошик, checkout, профіль, ціни й залишки (клієнтські «острівці»). Зміна ціни чи залишку має інвалідувати кеш за подією.

## 5. API

Усі маршрути в `poc/apps/storefront/src/app/api`. Сесія це `Authorization: Bearer <JWT>` з audience `session` і claims `sub`, `tenantId`, `role` (`tenant` або `platform`); HS256 зі спільним секретом `POC_JWT_SECRET`, `exp` обовʼязковий, TTL 1 год. Відповіді API мають `Cache-Control: no-store`. Помилки: 401 без токена, 403 чужий магазин, 404, 400 валідація, 409 конфлікт.

| Метод і шлях | Доступ | Що робить |
| --- | --- | --- |
| `POST /api/dev-token` | без токена, лише поза production | Токен для `user-a` (tenant-a), `user-b` (tenant-b), `admin-platform` (platform); інакше 404 |
| `GET /api/stores` | сесія | Магазини тенанта з `summary` |
| `PATCH /api/stores/:id` | сесія, власник | `name` (1–100 символів) і/або `serveType: 'dynamic'` (+ запуск `convert`, інвалідація) |
| `DELETE /api/stores/:id` | сесія, власник | Видаляє магазин; 409, поки йде задача; інвалідація |
| `GET` / `POST /api/stores/:id/pages` | сесія, власник | Список сторінок зі статусами; створення порожньої сторінки (`slug`, `title`, `locale`) |
| `GET` / `PUT` / `DELETE /api/stores/:id/pages/:slug` | сесія, власник | Чернетка; збереження (`data`, `source`) з валідацією; видалення (крім `home`). `?locale=`, за замовчуванням `uk` |
| `GET` / `POST /api/stores/:id/publish` | сесія, власник | Версії; публікація всіх чернеток знімком (невалідна сторінка 400) |
| `POST /api/stores/:id/publish/:versionId/rollback` | сесія, власник | Робить версію поточною |
| `GET /api/stores/:id/history` | сесія, власник | Журнал магазину і поточна версія |
| `POST /api/stores/:id/migrate` | сесія, власник | Задача переведення `{ tier }`; 202 |
| `POST /api/stores/:id/subdomain` | сесія, власник | Задача зміни піддомену `{ subdomain }`; старий хост перестає працювати одразу; 202 |
| `POST /api/provision` | сесія | Задача створення `{ name, subdomain, templateId, tier? }`; 202 |
| `GET /api/jobs`, `GET /api/jobs/:id` | сесія | Задачі тенанта |
| `POST /api/jobs/:id/retry`, `POST /api/jobs/:id/rollback` | сесія | Повтор; відкат (лише `provision`) |
| `GET /api/runs` | сесія | Журнал тенанта |
| `GET /api/templates` | сесія | Шаблони `{ id, name, serveType, previewUrl }` |
| `POST /api/templates` | роль `platform` | Новий порожній шаблон або `fromStoreId`: зберегти магазин як шаблон |
| `GET /api/blocks` | публічний | Метадані блоків з `previewUrl` на PNG у `/block-previews/` |
| `GET /api/blocks/products?collectionId=` | публічний | Товари колекції для канвасу редактора |
| `POST /api/preview-links` | сесія; `blocks` лише `platform` | `scope: 'preview'` → посилання `/_preview/:storeId/:slug?pt=` (токен на 5 хв); `scope: 'blocks'` → `/_blocks?pt=` |
| `POST /api/agent/generate` | сесія, власник | `{ storeId, slug, prompt }`: агент пише лише чернетку (`agent_generated`); невдача 422 |

CORS (`src/proxy.ts`) лише для `/api/*`: `Access-Control-Allow-Origin` дорівнює origin запиту, лише якщо той точно є в `META4_ORIGIN`; без `*` і без credentials. Preflight з іншого origin дає 403; дозволені методи `GET, POST, PUT, PATCH, DELETE, OPTIONS`.

## 6. Публічний сайт і превʼю

### Збудовано в PoC

- **Маршрутизація.** `src/proxy.ts` (у Next 16 middleware зветься proxy і мусить лежати в `src/`) нормалізує `Host` (нижній регістр, без порту й кінцевої крапки, лише коректні мітки) і переписує запит на `/sites/<host>/<path>`. Сторінка `sites/[host]/[[...slug]]` резолвить магазин і віддає опубліковану сторінку; slug лише з одного сегмента, інакше 404. Невідомий хост і прямий запит до `/sites/...` дають 404.
- `robots.txt` і `sitemap.xml` на магазин (`sites/[host]/…`); sitemap містить лише опубліковані сторінки.
- Публічна сторінка бере тему зі знімка версії; тема проходить санітайзер (`lib/theme.ts`: ключі `--[a-z0-9-]+`, значення hex/rgb/hsl/довжини/шрифти) і стає CSS-змінними.
- HTML містить контент без JS: `renderPage` (`lib/render-page.tsx`) рендерить Puck `Data` через `Render` з `@puckeditor/core/rsc`.
- **Службові маршрути** (теки `%5Feditor`, `%5Fpreview`, `%5Fblocks`, бо `_` у App Router робить теку приватною):

  | Маршрут | Доступ | Що показує |
  | --- | --- | --- |
  | `/_editor/:storeId/:slug` | токен від батьківського вікна через `postMessage` (`storefront:ready` → `storefront:auth`), лише з origin із `META4_ORIGIN`; поза production також `?user=<dev user>`: редактор сам бере `POST /api/dev-token` | Puck-редактор з кнопками «Зберегти» й «Опублікувати»; токен лише в стані React, не оновлюється (після 401 просить відкрити заново) |
  | `/_preview/:storeId/:slug?pt=` | preview-токен саме цього магазину й slug | Чернетка з живою темою магазину |
  | `/_blocks`, `/_blocks/:type?variant=&pt=` | blocks-токен (лише роль `platform`) | Каталог блоків і приклади, з яких зроблено PNG-превʼю |

  Для них `Content-Security-Policy: frame-ancestors <META4_ORIGIN>`, `X-Robots-Tag: noindex`, `Cache-Control: no-store`; без дійсного токена `/_preview` і `/_blocks` дають 403 ще в proxy. Для решти `frame-ancestors 'none'`. Усі відповіді мають `X-Content-Type-Options: nosniff` і `Referrer-Policy: no-referrer` (токени превʼю йдуть у query).
- `frame-ancestors` і CORS ставляться в proxy на кожен запит, бо `headers()` у `next.config.ts` обчислюються під час білда, а `META4_ORIGIN` це конфіг runtime.
- Превʼю збігається з публічною сторінкою лише одразу після публікації: `/_preview` бере живу тему магазину, публічна сторінка тему знімка.

### Ціль

Власні домени (TXT/CNAME, TLS, редірект `www`), таблиця доменів, локалі крім `uk`, вкладені slug, SEO на магазин (canonical, редіректи в даних, структуровані дані товару).

## 7. Адмінка: low-code сторінки Meta4

### Збудовано

Екрани адмінки це low-code сторінки (page JSON для `apps/lowcode`) у `apps/storefront-cms/lowcode` репозиторію `fest/meta4-storefront-poc`, гілка `storefront-poc-sites`. Докладно: `apps/storefront-cms/lowcode/README.md` там же. Маршрути відносні до `/:lng/app/:application/:uiApplication/`, тож відкриваються під будь-яким застосунком.

| Маршрут | Вміст |
| --- | --- |
| `storefront` | Розділ «Вітрина», вкладки в `?tab=`: «Сайти» (`stores`, за замовчуванням: пошук, сортування, фільтр, версії, режим хостингу; створення з шаблону за категоріями «Усі» / «Інтернет-магазини» / «Лендінги та сайти», публікація, переведення, видалення), «Завдання» (`jobs`: журнал тенанта з `GET /api/runs`, повтор, відкат, опитування щосекунди, поки щось виконується), «Агент» (відкриває сторінку агента remote у новій вкладці) |
| `storefront/:storeId` | Шапка сайту («Відкрити сайт», «Переглянути чернетку», «Опублікувати») і вкладки в `?tab=`: «Основна інформація» (`info`, за замовчуванням: перейменування, піддомен через задачу, переведення між рівнями, рядок «Пул», для статичного сайту «Увімкнути функції магазину»), «Сторінки» (`pages`: статуси й версії, додати, видалити, зберегти як шаблон), «Історія» (`history`: журнал сайту з кроками, поточна версія) |
| `storefront/:storeId/edit/:slug` | Редактор: `${STOREFRONT_URL}/_editor/:storeId/:slug?user=<dev user>` у блоці `Iframe` |

- Режим хостингу на картці й у рядку «Розміщення» вкладки інформації це лише бейдж `Server` (профілі `dynamic-shared` і `dynamic-dedicated`) або `Static` (`static-edge`); під час переведення замість нього «Переведення: <рівень>». Рівень `shared` / `dedicated` динамічного сайту видно лише в рядку «Пул» вкладки інформації. У статичного сайту немає кнопки переведення й рядка «Пул». Вкладки каталогу блоків на low-code сторінках немає.
- Користувач розробки (`user-a`, `user-b` за замовчуванням, `admin-platform`) задається параметром `?user=`, і кожне посилання між сторінками його несе. Сторінки беруть токен через `POST /api/dev-token` і при 401 беруть новий один раз.
- Адреса storefront це `STOREFRONT_URL` у js-файлі `constants` кожної сторінки (`http://localhost:3100`).
- Редактор в `Iframe` працює лише з storefront під `next dev`: блок `Iframe` не вміє `postMessage`, тому редактор бере dev-токен сам через `?user=`; під `next start` `?user=` ігнорується.
- Збірка й встановлення: сторінки збираються скриптами skill `lowcode-page-json` і копіюються в `fest/meta4/apps/shell/config/page-overrides/storefront/` (тека git-ignored, змін у `fest/meta4` не комітимо).
- Remote `storefront-cms` (React, `nx serve storefront-cms`, порт 4209, маршрут `/:lng/storefront/*`) лишився з першої ітерації: на low-code сторінки не перенесено каталог блоків і сторінку агента.

### Ціль

Справжній JWT Meta4 замість dev-токенів; міст `postMessage` між сторінкою Meta4 і редактором замість `?user=`; оновлення токена в iframe; домени й SEO в адмінці.

## 8. Локальний запуск

Потрібні Node 24 і npm 11.

```bash
cd poc && npm install
cd apps/storefront
META4_ORIGIN=https://ui.internal-dev.festcloud.ai:4200,http://localhost:4209 npm run dev
# сайти: http://store-a.localhost:3100, http://store-b1.localhost:3100, http://site-b4.localhost:3100
```

Shell Meta4 з low-code сторінками: у `fest/meta4` після встановлення сторінок `npm run dev -- shell auth lowcode`, далі маршрут `storefront` будь-якого застосунку, наприклад `https://ui.internal-dev.festcloud.ai:4200/uk/app/<application>/<uiApplication>/storefront?user=user-b`.

| Порт | Що |
| --- | --- |
| 3100 | storefront: `npm run dev` / `npm start`, e2e |
| 3101, 3102 | e2e-харнес (`e2e/harness/server.mjs`): дозволений origin і чужий origin |
| 3103 | e2e: другий `next start` з `POC_BENCH=1` |
| 3104 | `scripts/measure.mjs` (виміри H4) |
| 4209 | remote `storefront-cms` (`nx serve`, хост `ui.internal-dev.festcloud.ai`) |
| 4200 | shell Meta4 (https, `ui.internal-dev.festcloud.ai`) |

| Змінна | Що робить |
| --- | --- |
| `DATA_STATE_PATH` | Файл стану (поруч `<шлях>.jobs.json`). Без неї під `next dev` це `poc/.data/state.json`, інакше стан у памʼяті процесу |
| `POC_JWT_SECRET` | Секрет HS256. Обовʼязковий у production; поза ним без нього вбудований секрет розробки |
| `META4_ORIGIN` | Точні origin через кому: `frame-ancestors` службових маршрутів, дозволені батьки `postMessage`, CORS. За замовчуванням `http://localhost:4209`. Для low-code сторінок потрібен origin shell `https://ui.internal-dev.festcloud.ai:4200` |
| `POC_ALLOW_FAIL_AT=1` | Дозволяє `failAt` у задачах під `next start` |
| `POC_BENCH=1` | Вмикає `/bench/base-ui` і `/bench/mui` (інакше 404) |
| `ANTHROPIC_API_KEY` | З ним агент іде в `claudeAgentModel` (SDK не встановлено, шлях не перевірявся); без нього мок-модель |
| `STOREFRONT_URL` | Адреса сервера для `npm run capture-previews` (за замовчуванням `http://localhost:3100`) |

Стан і seed:

- `npm run dev:reset` (в `apps/storefront`) видаляє `poc/.data/state.json` і файл задач; наступний старт сіє стан заново. Тека `poc/.data` git-ignored.
- Seed: `store-a` (tenant-a, 3 версії); у tenant-b `store-b1` (переведений на `dedicated`, чернетка змінена після публікації), `store-b2` (відкочений на версію 1), `store-b3` (створення впало на `assign_subdomain`, без піддомену й версій), `site-b4` (статичний сайт); шаблони `tpl-fashion`, `tpl-grocery` (динамічні), `tpl-business`, `tpl-landing`, `tpl-empty` (статичні); 24 товари колекції `col-demo`. Історія seed рахується від моменту старту.
- Production-режим: `npm run build`, потім `DATA_STATE_PATH=… POC_JWT_SECRET=… npm start`; `/api/dev-token` і `?user=` там вимкнені.

Превʼю-картинки блоків: білд, запущений `next start -p 3100` з тими самими `POC_JWT_SECRET` і `DATA_STATE_PATH`, потім `npm run capture-previews` (потрібна мережа для фото з picsum.photos). Виміри H4: білд, потім `node scripts/measure.mjs` (сам запускає сервер на 3104 і перезаписує [docs/poc/measurements.json](poc/measurements.json)).

## 9. Тести

```bash
cd poc
npm test             # Vitest по всіх пакетах
npm run typecheck
cd apps/storefront
npx playwright install chromium   # один раз
npm run e2e          # playwright test
```

`npm run e2e` сам робить `next build` і піднімає сервери на 3100, 3101, 3102 і 3103 з тимчасовим `DATA_STATE_PATH`, `POC_JWT_SECRET=test-secret` і `POC_ALLOW_FAIL_AT=1`; токени тести випускають самі через `signToken`. Порти мають бути вільні: якщо на 3100 працює `next dev`, запускати на копії застосунку зі зсунутими портами.

| Spec (`apps/storefront/e2e`) | Що доводить |
| --- | --- |
| `multitenancy` | Один білд віддає різні магазини за `Host`; невідомий хост, невідома сторінка й прямий `/sites/...` дають 404; sitemap лише свого магазину; контент без JS |
| `editor` | Редактор рендерить ту саму розмітку Banner, що й публічна сторінка; правка → збереження → публікація; чужий origin і недійсний токен не відкривають чернетку; `?user=` не працює під `next start` |
| `preview` | `/_preview` показує чернетку; 403 без токена, з токеном іншого магазину і простроченим; після публікації HTML превʼю дорівнює публічному; `frame-ancestors` |
| `blocks` | Каталог блоків, PNG-превʼю, `/_blocks` лише з blocks-токеном платформи |
| `cache` | Публікація одного магазину не змінює HTML іншого; відкат повертає попередній контент |
| `cors` | CORS лише для дозволеного origin, preflight включно |
| `provision` | Новий магазин працює без перебілда; збій → повтор → відкат; 403/409/404; видалення; переведення `dedicated` → `shared` і відкат у історії |
| `agent` | Агент пише лише чернетку; чужий тенант 403 |
| `bench` | Сторінки бенчмарку Base UI і MUI працюють однаково; без `POC_BENCH` 404 |

## 10. Рішення

| ADR | Рішення |
| --- | --- |
| [0001 редактор](decisions/0001-site-editor.md) | Варіант C: Puck у Next-фронті, вбудований у Meta4 через iframe; одна схема блоків для редактора, рендера й агента. Стек блоків (Q14): **Base UI і CSS Modules**, підтверджено замовником; аргумент це відсутність CSS-in-JS під час виконання і серверні компоненти, а не LCP (виміри H4 у [measurements.json](poc/measurements.json)) |
| [0002 сховище](decisions/0002-content-store.md) | Hasura/Postgres замість Strapi; Strapi повністю замінюється після міграції наявного клієнта (фаза 7) |
| [0003 агент](decisions/0003-agent-page-generation.md) | Агент збирає Puck `Data` лише з наявних блоків, результат валідується, публікує лише людина |
| [0004 розміщення](decisions/0004-deployment-tiers.md) | Один образ як спільний і виділені пули; рівень у даних (`Store.tier`); `serveType` і похідний профіль; статичний сайт завжди `shared`, перехід лише static → dynamic |

### Гіпотези PoC

| # | Гіпотеза | Вердикт | Межі |
| --- | --- | --- | --- |
| H1 | Один білд обслуговує кілька магазинів за `Host` | підтверджено | Лише `*.localhost`, локаль `uk`, односегментні slug |
| H2 | Puck-редактор і серверний рендер на тих самих блоках | підтверджено | У новому застосунку Next 16, не в `msf_pv` |
| H3 | Редактор в iframe автентифікується токеном через `postMessage`, чужий магазин недоступний | підтверджено на харнесі | Живого мосту з JWT Meta4 немає; у shell редактор працює з dev-токеном через `?user=` |
| H4 | Base UI + CSS Modules дають менший JS і кращий LCP, ніж MUI | частково | JS на 5,8% менший (198 419 проти 210 740 Б), LCP 913 проти 909 мс, TBT 54 проти 55 мс; одна машина, 3 прогони |
| H5 | Публікація створює знімок, інвалідація `store:<id>` не зачіпає інших | підтверджено | Один процес; між інстансами не доведено |
| H6 | Агент збирає валідну сторінку з наявних блоків | частково | Конвеєр валідації з мок-моделлю; справжня модель не запускалась |
| H7 | Магазин із шаблону задачею зі статусами, повтором і відкатом без білда | підтверджено | Один процес; задача синхронна; без DNS і TLS |

### Відкриті питання

| # | Питання | Пропозиція / стан |
| --- | --- | --- |
| Q2 | Один тенант = один магазин? | Модель допускає кілька, PoC теж |
| Q5 | Платіжні провайдери й ринки | Відкрито; залежить від Q12 |
| Q6 | Де розгортається runtime і яка CDN | GCP + Cloud CDN, уточнити з інфраструктурою; від CDN залежить, чи працює `Cache-Tag` |
| Q7 | Акаунти покупців чи гостьовий checkout у v1 | Гостьовий checkout у v1 |
| Q8 | Remotes у репозиторії `meta4`? | Так: `RemoteName` закритий ([meta4-reference.md §11](reference/meta4-reference.md#11-що-це-означає-для-multi-storefront)); адмінка тепер переважно low-code сторінки |
| Q9 | Звʼязок тенанта Meta4 з магазином, `mplId`, CRM; де реєстр звʼязків | Новий реєстр в Hasura; зʼясувати tenant-manager і `workgroup` |
| Q10 | Що вже покриває OMS: каталог-контент, замовлення, платежі, доставка | Дослідити Hasura-схему OMS до фази 3 |
| Q11 | Як виносити клієнтську логіку Pianavyshnia | Конфіг магазину + опційні блоки; чисте ядро |
| Q12 | Хто тенанти: франчайзі одного бренду чи незалежні продавці? | **Відкрито, впливає на платежі, юридичну частину й каталог** |
| Q13 | Як створюється шаблон і хто його підтримує | Шаблонний магазин у базі + копіювання; власник платформа (так і в PoC) |

Закриті: Q1 (Hasura, ADR 0002), Q3 (Next.js 16 / React 19: один білд на всі магазини, H1; перенесення `msf_pv` не перевірялось), Q4 (редактор, ADR 0001), Q14 (Base UI і CSS Modules).

## 11. Не збудовано і наступні кроки

Що PoC не доводить і що треба зробити:

- **Hasura** замість мок-шару: інтерфейс `DataStore` як контракт, напрям мапінгу в [«MSF: структура даних»](https://claude.ai/artifact/KDMJaxd4TzKyouhPjQWTAm); права на рівні рядків і негативні тести на підміну `store_id` до першого магазину.
- **JWT Meta4** замість HS256 dev-токенів; міст `postMessage` у живому shell; оновлення токена в iframe.
- **Пули** ([ADR 0004](decisions/0004-deployment-tiers.md)): маршрутизація й обмеження магазинів на інстанс, реєстр із `Store.tier`, інвалідація між інстансами.
- **Спільний `cacheHandler`** (Redis чи GCS), щойно runtime працює більш ніж на одному екземплярі.
- **Статичний експорт** для `static-edge` у бакет за CDN.
- **Асинхронні задачі** зі станом у базі; **справжня модель агента** на тих самих тестах (`agent.test.ts`), вхід із Figma чи зображення, `./AgentPanel` Meta4.
- **Власні домени**, TLS, SEO й редіректи на магазин; обмеження піддоменів (довжина 63, зарезервовані імена).
- **Вбудовування в `msf_pv`** (Next 14 / React 18) не перевірялось; блоки й редактор переносити на Next 16 / React 19.

Відомі дефекти PoC (перевірено в коді `6ab1115`):

- `MAX_PAGE_BYTES` рахує символи UTF-16, а не байти (`packages/block-schema/src/validate.ts`).
- `GET /api/templates` дає `previewUrl` на `/_preview/...` без токена, тож картка шаблону не може його показати.
- Превʼю бере живу тему магазину, публічна сторінка тему знімка; канвас редактора теми не застосовує.
- `cachedPublished` кешує й `null` для довільних slug; `robots.txt` і `sitemap.xml` беруть `x-forwarded-proto` без перевірки.
- `POST /api/dev-token` відповідає без `no-store`.
- Рік `s-maxage` для `static-edge` діє й на 404 зарезолвленого хоста (CDN може тримати 404 до очищення за `Cache-Tag`); помилка читання, крім `NotFoundError`, у `cache-policy.ts` дає 500.

### Фази

| Фаза | Результат | Критерій готовності | Стан на 2026-12-08 |
| --- | --- | --- | --- |
| 0. Spike | Runtime резолвить магазини за `Host` з Hasura; 5–7 блоків у Puck з серверним рендером; міст автентифікації; агент збирає сторінку за схемою | Два домени, дві сторінки, крос-читання неможливе; агентський результат валідний | На мок-даних: `Host` → магазин, 7 блоків, `postMessage` на харнесі, ізоляція в шарі даних і токені. Лишилося: Hasura, JWT Meta4, живий міст, справжня модель агента |
| 1. Реєстр і оркестратор | Реєстр звʼязків, задачі, створення магазину з шаблону, піддомен | Тенант отримує магазин без розробника | Задачі `provision`, `migrate`, `subdomain` з кроками, повтором, відкатом і журналом в одному процесі. Додати: асинхронність, стан у базі, реєстр |
| 2. Редактор і публікація | Адмінка, чернетки, публікація, відкат, кеш з тегами | Член тенанта створює й публікує сайт | Low-code сторінки в shell, `/_editor`, `/_preview`, публікація, відкат, `Cache-Control` і `Cache-Tag` за профілем. Додати: JWT Meta4, оновлення токена, тему в канвасі, спільний кеш для кількох екземплярів |
| 3. Каталог | Колекція → каталог, блоки каталогу | Товари на сайті, зміна ціни оновлює кеш | Лише мок-товари для ProductGrid |
| 4. Замовлення | Кошик, checkout, платіж тенанта, OMS | Наскрізне замовлення в тестовому режимі | Не почато |
| 5. Домени й масштаб | Власні домени + TLS, пули, спільний кеш, навантажувальний тест | Власний домен за хвилини | Рівень і профіль у даних; пулів і доменів немає |
| 6. Агент і розширення | Агент у продакшені, ліміти, локалізація, доставка, знижки | Окремо планується | Шов `AgentModel` і цикл валідації з мок-моделлю |
| 7. Міграція зі Strapi | Імпорт контенту Pianavyshnia, вимкнення Strapi | Клієнт працює на новій системі | Не почато |

### Ще потрібно (поза початковим потоком)

| Тема | Що треба |
| --- | --- |
| Гроші й закон | Платіжний акаунт тенанта, фіскалізація чеків, ключ доставки тенанта, юридичні сторінки в шаблоні |
| Повідомлення | SMS для входу й листи про замовлення від імені магазину |
| SEO на магазин | sitemap, robots (є в PoC), редіректи в даних, GTM, валюта, мови, регіональні обмеження |
| Експлуатація | Ліміти й тарифи, логи й метрики з `store_id`, блокування магазину, бекапи, без логування персональних даних і секретів |
| Клієнтська логіка | Відокремити специфіку Pianavyshnia від ядра `msf_pv` |
| Ролі | Модель Meta4 `<data_component>_<action>`: owner/admin, content editor, merchandiser, fulfilment; запрошення членів тенанта розгортає оркестратор |
| Секрети тенанта | Платіжні ключі, SMS, Нова Пошта лише на backend, не в образі (P8) |

### Нефункціональні вимоги

- LCP < 2.5 с на кеш-хіті; публікація видима < 1 хв.
- SEO: SSR/ISR, sitemap і robots на магазин, canonical, структуровані дані товару.
- Безпека: тести на крос-тенантний доступ, rate limit, CSRF для checkout, санітизація rich-text, обмеження tools агента.
- Спостережуваність: логи й метрики з `tenant_id`/`store_id`.
- Конфігурація в runtime (P7): один образ на всі середовища.

## 12. Що де живе

| Що | Де |
| --- | --- |
| Код PoC | Цей репозиторій, `poc/`, гілка `feat/sites` (`feat/poc` відстає: без `serveType` і профілів) |
| Low-code сторінки й remote `storefront-cms` | `fest/meta4-storefront-poc`, локальна гілка `storefront-poc-sites` (`e5e560606`, на 11 комітів попереду `feat/storefront-poc`); `apps/storefront-cms/lowcode` і `apps/storefront-cms` |
| Встановлені сторінки | Копія в `fest/meta4/apps/shell/config/page-overrides/storefront/` (git-ignored) |
| Модель даних і мапінг на Hasura | Артефакт [«MSF: структура даних»](https://claude.ai/artifact/KDMJaxd4TzKyouhPjQWTAm) |
| Довідки про зовнішні репозиторії | [docs/reference/](reference/): Meta4, Strapi, `msf_pv` |
| Рішення | [docs/decisions/](decisions/) |
| Виміри H4 | [docs/poc/measurements.json](poc/measurements.json) |
| Робочі нотатки | `.superpowers/sdd/` (git-ignored, може зникнути) і `approuches.md` (нотатки про підходи до розміщення) |
