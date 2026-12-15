# Multi-storefront: архітектура

Статус на 2026-12-11. Код PoC: тека `poc/` цього репозиторію, гілка `shop-poc`. Адмінка: low-code сторінки Meta4 в `apps/storefront-cms` репозиторію `fest/meta4`, локальна гілка `spike/native-editor-variant-d` (не запушено). §1–7 описують те, що збудовано; ціль, яку ще не збудовано, окремо в [§9](#9-цільова-архітектура-не-збудовано). Вимоги в [product-requirements.md](product-requirements.md), фази й прогрес у [roadmap.md](roadmap.md).

## 1. Огляд і компоненти

Тенант Meta4 без участі розробників отримує вебсайт (магазин або простий сайт) з шаблону, з редактором сторінок і генерацією агентом. Адмінка живе в Meta4 (площина керування), публічні сайти обслуговує окремий Next.js runtime за `Host` (площина доставки).

| Компонент | Де | Що робить |
| --- | --- | --- |
| `@msf/block-schema` | `poc/packages/block-schema` | Схема блоків на zod: пласкі блоки товару (`ProductGallery`, `ProductMeta`), примітиви (Stack, Grid, Text, Button, Image, базові елементи, блоки магазину `ProductList` і `Cart`, контейнер `Form` і поля форм Input, Select, Checkbox, Switcher у `form-blocks.ts`, контейнери Accordion, Modal, Carousel, List у `layout-blocks.ts`) і секції (`SECTION_TYPES`); `validatePage`, JSON Schema для агента; тема (`themedPage`, санітайзер, кольори), `formatIssues`. Без React і Next |
| `@msf/blocks` | `poc/packages/blocks` | React-компоненти блоків (CSS Modules) і `buildPuckConfig` з JSON Schema, список PNG-превʼю блоків |
| `@msf/editor` | `poc/packages/editor` | `PuckEditorShell` (Puck without an iframe, with its own toolbar, left rail, inspector and zoomed canvas) and `PagePreview` (a page rendered with the site's renderer inside the same isolated canvas), with `canvas.css`, `canvas-reset.css` and `canvas-tokens.css`. Not imported by the public site. See [ADR 0010](decisions/0010-native-editor-vs-iframe.md) and [ADR 0011](decisions/0011-site-layout-and-editor-chrome.md) |
| `@msf/data` | `poc/packages/data` | Мок-шар даних за інтерфейсом `DataStore` (JSON-файл), задачі (`JobsApi`), журнал запусків, seed, каталог шаблонів сторінок (`page-templates.ts`) |
| `@msf/storefront` | `poc/apps/storefront` | Next.js 16.5 / React 19.3: public sites by `Host`, `/_preview`, `/_blocks`, REST API, бенчмарк `/bench` |
| Low-code pages | Meta4, `apps/storefront-cms/lowcode` | The admin: sites, jobs, the site page with tabs; the editor and the preview are remote blocks of `storefront-cms` ([§7](#7-адмінка-low-code-сторінки-meta4)) |
| Remote `storefront-cms` | Meta4, `apps/storefront-cms`, branch `spike/native-editor-variant-d` | The React remote from the first PoC iteration. It exposes the low-code blocks `page-editor` and `page-preview` (the native editor and page preview, built from the `@msf/*` packages when `MSF_SPIKE_DIR` points at this repository; `npm run dev` in Meta4 sets it for a sibling checkout) and still serves the block catalog and the agent page |

### Інші системи

Довідки в [docs/reference/](reference/).

| Що | Де | Роль |
| --- | --- | --- |
| Meta4: shell + remotes (Nx, Module Federation), Host API, lowcode | `fest/meta4` | Площина керування ([meta4-reference.md](reference/meta4-reference.md)) |
| Meta4 backend: Hasura, security-service (JWT), tenant-manager, meta4agent | зовнішні сервіси | Тенанти, користувачі, права, агент |
| OMS Meta4 (Hasura: `pricing`, номенклатура, колекції, workgroup) | зовнішній сервіс | Каталог, ціни, замовлення |
| Storefront-фронт `msf_pv` (Next.js 14, ~30 CMS-блоків) | `fest/mfe-related/msf_pv` | Фронт наявного клієнта ([storefront-frontend-reference.md](reference/storefront-frontend-reference.md)) |
| Strapi 5: Space → Project → контент | `fest/mfe-related/strapi` | Замінюється Hasura ([ADR 0002](decisions/0002-content-store.md)); до міграції обслуговує наявного клієнта ([strapi-reference.md](reference/strapi-reference.md)) |

## 2. Модель даних

Типи в `poc/packages/data/src/types.ts`. API й дані кажуть `store`, інтерфейс каже «сайт».

| Сутність | Поля й правила |
| --- | --- |
| `Store` | `tenantId`, `name`, `isTemplate`, `subdomain` (порожній у шаблону й у магазину, чия задача впала до `assign_subdomain`), `theme` (CSS-змінні), `settings` (`{ seo: { titleTemplate, description } }`, порожній рядок означає вбудоване значення; у старих файлів стану дефолт), `locales`, `shopEnabled` (сайт є магазином), `shopDisabled` (магазин вимкнули й не вмикали знову), `supportsShop` (шаблон дозволяє ввімкнути магазин під час створення), `serveType` (`dynamic` / `static`), `tier` (`shared` / `dedicated`, статичний сайт завжди `shared`), `updatedAt`/`updatedBy`, `draftChangedAt` (остання зміна сторінок, теми чи налаштувань), `layout` (`{ header, footer }`: спільні шапка й підвал чернетки: Stack із зарезервованими `id` `site-header` і `site-footer`; [§6](#6-публічний-сайт-і-превʼю)) |
| Шаблон | Той самий `Store` з `isTemplate: true` під тенантом `platform` (`PLATFORM_TENANT`). Створювати й зберігати шаблони може лише роль `platform` |
| `Revision` | Версія чернетки сторінки (`slug`, `locale`, `data` це Puck `Data`), `source`: `editor` / `agent_generated` / `template` / `restore`. Чернетка це остання ревізія; видалена сторінка (мітка `deletedPages`) для чернетки відсутня, ревізії лишаються для `restorePage`, поки сторінка жива. У списку ревізій `versions` це версії (`0.0.N`), знімок яких її використав |
| `PublishVersion` | Незмінний знімок усіх сторінок, теми й `layout` магазину (сторінки в ньому без шапки й підвалу); `number` іде від 1 на магазин; `basedOnId` це жива версія на момент публікації. Вибіркова публікація бере голову лише вибраних сторінок, решту переносить із живої версії ([ADR 0007](decisions/0007-selective-publish-and-rollback.md)). Поточна версія це вказівник `currentId`; відкат лише переставляє вказівник і номера не бере |
| `PageSummary.status` | Обчислюється порівнянням чернетки з поточною версією: `published`, `changed`, `new`, `removed` (ще в поточній версії, але видалена з чернетки). `version` це номер версії, з якої сторінка не змінювалась |
| `RunRecord` | Запис журналу запусків ([§3](#3-журнал-запусків-і-задачі)) |
| `PageTemplate` | Стартовий шаблон сторінки в коді (`page-templates.ts`), не запис стану: `id`, `category`, `title`, `description`, `blocks` без шапки й підвалу, необов'язковий `slug`. Категорії: About, Services, Lists, Portfolio & Galleries, Contact, Legal, Landing / Promo, 404. Не плутати з шаблоном сайту |
| `Catalog` | Mock-каталог `{ id, name }`: «Напої», «Сувеніри», «Випічка та десерти», «Мерч та одяг», «Бакалія» (`mock-catalogs.ts`, по 5 товарів). Лише джерела одноразового імпорту в `StoreProduct`. Однакові для всіх тенантів, лише читання |
| `Product` | SKU з однією ціною (`price`), лише читання: `{ id, collectionId, sku, name, description, price, imageUrl }` |
| `StoreProduct` | Товар одного сайту: прив'язаний (`platformProductId`, порожні `title`/`description`/`imageUrl` беруться з платформи) або власний (свої `sku`, `price`, тексти); `hidden` прибирає з сітки й сторінки товару. Імпорт пропускає товар, який уже є на сайті за платформеним id чи `sku`. Деталі в [дизайні](superpowers/specs/2026-12-11-local-products-design.md) |
| `Order` | `number` від 1 на сайт, `customer` (ім'я, телефон), `lines` (товар, кількість, ціна й назва з сервера), `total`. Найновіші першими |
| `Job` | Задача з кроками; живе окремо від стану ([§3](#3-журнал-запусків-і-задачі)) |
| `StoreSummary` | Для списку сайтів: `status` (`published` / `draft`), опублікована й чернеткова версія (`0.0.N`), `serveType`, `tier`, `profile` (похідний, [§4](#4-розміщення-tier-servetype-профілі-кеш)), `migratingTo` (рівень, куди йде активне переведення), `themeChanged` (тема чернетки відрізняється від теми живої версії), `settingsChanged` (те саме для налаштувань; чернетка відрізняється, якщо різні сторінки, тема чи налаштування) |

Ізоляція: кожен метод `DataStore` приймає `tenantId` явно і перевіряє власника (`assertOwner`); чужий магазин дає `ForbiddenError` (403) без змін стану. Id від клієнта шукаються лише серед власних ключів обʼєкта (`own()` через `Object.hasOwn`), тож `__proto__` чи `constructor` не знаходять запис. Публічний сайт отримує `storeId` лише із зарезолвленого хоста, не з запиту.

Резолвінг хоста: `domains.resolve` шукає не-шаблонний магазин, у якого `<subdomain>.localhost` дорівнює хосту. Таблиці доменів немає; власних доменів теж.

Зберігання:

- Стан `State` (`stores`, `pages`, `versions`, `runs`, `catalogs`, `products`, `storeProducts`, `retiredProducts`, `orders`, `formSubmissions`) це один JSON-файл; задачі в сусідньому `<файл>.jobs.json`. Кожна операція перечитує файл і записує його атомарно (тимчасовий файл + rename).
- Файл використовується лише з `DATA_STATE_PATH` або під `next dev` (`poc/.data/state.json`); інакше стан у памʼяті процесу ([local-dev.md](operations/local-dev.md#змінні-середовища)).
- `normalize()` дочитує старі файли: без `tier` → `shared`, без `serveType` → `dynamic`, без `shopEnabled` → `Boolean(collectionId)`, а товари старих каталогів зі спільним контентом і перевизначеннями стають рядками `StoreProduct` з `id` платформеного товару; без `runs` → запуски публікацій відновлюються з версій. Старі демо-каталоги `col-demo` і `col-coffee` прибираються, а сайти й блоки, що на них посилались, переводяться на mock-каталоги; шаблони, яких ніхто не редагував, отримують поточний набір стартових сторінок.
- Seed (`packages/data/src/seed.ts`, `seedState(now)`) генерується в коді, з історією відносно моменту запуску ([local-dev.md](operations/local-dev.md#стан-і-seed)).

Цільова модель на Hasura: [§9](#модель-даних-hasura).

## 3. Журнал запусків і задачі

Журнал запусків (`state.runs`) це єдине джерело історії магазину. Задачі (`packages/data/src/jobs.ts`) виконують кроки і віддзеркалюють кожну спробу в запуск.

| Вид запуску (`RunKind`) | Звідки | Кроки |
| --- | --- | --- |
| `provision` | задача `POST /api/provision` | `create_store`, `clone_pages`, `assign_subdomain`, `publish` |
| `migrate` | задача `POST /api/stores/:id/migrate` | `prepare_pool`, `switch_routing`, `release_pool` |
| `subdomain` | задача `POST /api/stores/:id/subdomain` | `assign_subdomain`, `release_subdomain` |
| `publish` | `POST /api/stores/:id/publish` | один миттєвий крок `publish` |
| `rollback` | `POST /api/stores/:id/publish/:versionId/rollback` | один миттєвий крок `publish`; запуск несе цільову версію і `fromVersionId` |
| `convert` | `PATCH /api/stores/:id { serveType: 'dynamic' }` | один миттєвий крок `convert` |
| `theme` | `PATCH /api/stores/:id { theme }` | один миттєвий крок `theme` |
| `settings` | `PATCH /api/stores/:id { settings }` | один миттєвий крок `settings` |
| `restore_revision` | відновлення ревізії чи видаленої сторінки | один миттєвий крок `restore_revision` |

Правила:

- Статуси задачі й запуску: `pending`, `running`, `done`, `failed`, `rolled_back`. Кроки: `pending`, `running`, `done`, `failed`, з часом і помилкою.
- Кроки ідемпотентні. Повтор (`POST /api/jobs/:id/retry`) створює новий запуск тієї ж задачі з `attempt` + 1; виконані кроки копіюються з первісним часом, невдала спроба лишається в історії. Повтор виконаної задачі повертає її як є, відкоченої дає 409. Якщо магазин зник поза задачею, `provision` починається спочатку, інші задачі дають 404.
- Відкат задачі (`POST /api/jobs/:id/rollback`) дозволено лише для `provision`: він видаляє магазин разом з його сторінками, версіями й запусками; задача лишається зі статусом `rolled_back`. `migrate` і `subdomain` відмовляють 409, як і задача в стані `running`.
- Одна активна задача на магазин: `migrate` і `subdomain` під замком магазину перевіряють, що в нього немає задачі `pending`/`running`, інакше 409. `DELETE /api/stores/:id` теж дає 409, поки задача йде.
- Задачі однієї задачі-id серіалізуються в межах процесу (ланцюг промісів), тож паралельні повтор і відкат не перемішують кроки. Між процесами файл задач працює за правилом «останній запис перемагає».
- Збій для тестів: поле `failAt` (назва кроку) у тілі запиту задачі, спрацьовує раз; приймається поза production або з `POC_ALLOW_FAIL_AT=1`.
- `POST /api/provision`, `.../migrate` і `.../subdomain` відповідають 202 лише після завершення задачі, тож відповідь уже містить кінцевий стан.

Історія: `toHistory` (`history.ts`) перетворює запуски на рядки з версіями `0.0.N` і позначає `live` лише в найновішого виконаного запуску, що поставив поточну версію (в інтерфейсі «Поточна версія»). `GET /api/stores/:id/history` дає історію одного магазину, `GET /api/runs` весь журнал тенанта з `storeId` і `jobId`.

## 4. Розміщення: tier, serveType, профілі, кеш

Рішення: [ADR 0004](decisions/0004-deployment-tiers.md) (рівні й пули), [ADR 0005](decisions/0005-serve-type-and-profiles.md) (тип обслуговування й профілі).

- **Рівень** `Store.tier` задають при створенні; змінює лише задача `migrate`, атомарно в кроці `switch_routing`. `prepare_pool` і `release_pool` нічого не роблять: пулів немає, усі магазини обслуговує один процес.
- **Тип обслуговування** `Store.serveType` при створенні визначає перемикач магазину: `dynamic`, коли `shopEnabled` увімкнено (типово для шаблонів з `supportsShop`), і `static`, коли вимкнено. Статичний сайт не може бути `dedicated` (400 при створенні, 409 на `migrate`). `PATCH /api/stores/:id { shopEnabled: true }` робить статичний сайт динамічним, лише в цей бік; `{ serveType: 'dynamic' }` робить те саме без магазину.
- **Стартові сторінки.** `tpl-landing` і `tpl-empty` мають лише `/` (у порожнього без блоків), `tpl-business` має `/`, `/about`, `/contact`, `tpl-fashion` і `tpl-grocery` мають `/` з `ProductList`, `/delivery`, `/contact`. Увімкнення магазину (при створенні або `PATCH { shopEnabled: true }`) додає відсутні `ProductList` на головній, `/delivery` і `/contact`; видалену власником сторінку не відновлює. На опублікованому сайті додані сторінки публікуються одразу, головна лише якщо в ній не було неопублікованих змін.
- **Профіль** `profileOf(store)`: `static-edge`, `dynamic-shared` або `dynamic-dedicated`; не зберігається.
- **Заголовки CDN.** `src/proxy.ts` після переписування публічного запиту ставить `Cache-Control` за профілем і `Cache-Tag: store:<id>` (`lib/cache-policy.ts`):

  | Профіль | `Cache-Control` |
  | --- | --- |
  | `static-edge` | `public, s-maxage=31536000, stale-while-revalidate=86400` |
  | `dynamic-shared`, `dynamic-dedicated` | `public, s-maxage=60, stale-while-revalidate=300` |

  Під `next dev` Next замінює `Cache-Control` на `no-store`; значення за профілем видно під `next start`. `/_preview` і `/_blocks` завжди `no-store`, як і `/cart`, `/checkout`, `/order/*` (вони персональні).
- **Кеш Next.** Опублікована сторінка читається через `unstable_cache` з ключем `['published', storeId, slug, locale]` і тегами `store:<id>`, `page:<storeId>:<slug>` (`lib/cache.ts`, `lib/cache-keys.ts`). Інвалідується лише `store:<id>` через `revalidateTag('store:<id>', { expire: 0 })`: після публікації, відкату, `DELETE` магазину, переходу на `dynamic` і після кожної задачі (`lib/jobs-http.ts`). Тегу товару немає.
- Статичний сайт рендерить той самий Next; відрізняється лише політика кешу.

## 5. API

Усі маршрути в `poc/apps/storefront/src/app/api`. Сесія це `Authorization: Bearer <JWT>` з audience `session` і claims `sub`, `tenantId`, `role` (`tenant` або `platform`); HS256 зі спільним секретом `POC_JWT_SECRET`, `exp` обовʼязковий, TTL 1 год. Відповіді API мають `Cache-Control: no-store`. Помилки: 401 без токена, 403 чужий магазин, 404, 400 валідація, 409 конфлікт.

| Метод і шлях | Доступ | Що робить |
| --- | --- | --- |
| `POST /api/dev-token` | без токена, лише поза production | Токен для `user-a` (tenant-a), `user-b` (tenant-b), `admin-platform` (platform); інакше 404 |
| `GET /api/stores` | сесія | Магазини тенанта з `summary` |
| `PATCH /api/stores/:id` | сесія, власник | `name` (1–100 символів) і/або `serveType: 'dynamic'` (+ запуск `convert`, інвалідація); або окремо `{ theme: SiteTheme }`: тема **чернетки** у згрупованому форматі (`colors` з групами `primary`, `secondary`, `accent` і власними до 8, кожна з `source` `#rrggbb`; `neutrals` `bg`, `surface`, `text`; `fonts` `heading`, `body` зі списку `system-ui`, `Inter`, `Georgia`, `Merriweather`, `Roboto`, `Open Sans`; правила в `packages/block-schema/src/theme-rules.ts`). Завжди **замінює** `store.theme` цілком, `merge` відхиляється. Оновлює `updatedAt`, тож `themeChanged` стає true до публікації; пише запуск `theme`; жива версія й кеш не змінюються. 400 з шляхом поля й правилом (`colors.primary.source: Colour must be #rrggbb`), старий плаский формат 400, чужий тенант чи шаблон 403 (як в інших полях), `theme` разом з іншими полями 400. Або окремо `{ settings: { seo: { titleTemplate?, description? } } }`: налаштування **чернетки**, поля зливаються по одному (порожній рядок очищає, непередане лишається). Рядки обрізаються; `titleTemplate` до 120 символів, може містити `%page_title%` не більше разу, інших `%…%` немає; `description` до 320; керівних символів і переносів немає; невідомі ключі відхиляються; хоча б одне поле обов'язкове (правила в `packages/data/src/settings-rules.ts`). Оновлює `updatedAt`, тож `settingsChanged` стає true до публікації; пише запуск `settings` (крок `settings`); жива версія й кеш не змінюються. 400 з назвою поля, чужий тенант чи шаблон 403, `settings` разом з `name`, `serveType`, `theme` чи `merge` 400. Або окремо `{ shopEnabled, catalogId? }`: `true` вмикає магазин (статичний сайт стає динамічним, додаються [сторінки магазину](#4-розміщення-tier-servetype-профілі-кеш), каталог `catalogId` імпортується один раз), `false` вимикає (`shopDisabled`; сторінки, товари й замовлення лишаються); `catalogId` без `shopEnabled: true` чи невідомий 400; разом з іншими полями 400 |
| `DELETE /api/stores/:id` | сесія, власник | Видаляє магазин; 409, поки йде задача; інвалідація |
| `GET` / `POST /api/stores/:id/pages` | сесія, власник | Список сторінок зі статусами; створення сторінки (`locale`; необов'язкові `slug`, `title`, `templateId`; без `templateId` сторінка порожня й потребує `title`): `slug` береться з запиту, інакше з шаблону (`404`), інакше вільний від назви (українські літери транслітеруються, наявні та зарезервовані slug минаються); зайнятий заданий `slug` це 409 |
| `PATCH /api/stores/:id/pages/:slug` | сесія, власник | Перейменування (`title`, `slug`; новий `slug` нормалізується до `a-z0-9-`): адреса головної, системної, `/404` чи вже опублікованої сторінки не змінюється (400), зайнята це 409. Нова назва це нова ревізія. `?locale=` |
| `POST /api/stores/:id/pages/:slug/duplicate` | сесія, власник | Копія чернетки сторінки під вільним slug (`<slug>-copy`, `-copy-2`…) з назвою `<назва> (copy)`; 201. Системну чи зарезервовану сторінку не копіює (400). `?locale=` |
| `GET` / `PUT` / `DELETE /api/stores/:id/pages/:slug` | сесія, власник | Чернетка; збереження (`data`, `source`) з валідацією; м'яке видалення (крім поточної головної, ревізії лишаються). `?locale=`, за замовчуванням `uk` |
| `GET /api/stores/:id/pages/:slug/published` | сесія, власник | Опублікована версія сторінки (для превʼю в адмінці). `?locale=` |
| `GET /api/stores/:id/pages/:slug/revisions`, `GET …/revisions/:revisionId` | сесія, власник | Список ревізій сторінки; одна ревізія з даними. `?locale=` |
| `POST /api/stores/:id/pages/:slug/revisions/:revisionId/restore` | сесія, власник | `{ basedOnId? }`: нова чернетка з ревізії; 409, якщо `basedOnId` вже не голова. `?locale=` |
| `POST /api/stores/:id/pages/:slug/restore` | сесія, власник | Повертає в чернетку видалену, але ще живу сторінку: 201 нова ревізія `restore` з живої. 404, якщо сторінка не видалена або вже не жива. `?locale=` |
| `GET /api/stores/:id/theme` | сесія, власник | `{ theme }`: тема чернетки магазину (для полотна редактора); чужий тенант 403 |
| `GET` / `POST /api/stores/:id/publish` | сесія, власник | Версії; публікація знімком. Без тіла чи з `{}` усе (усі чернетки, тема й налаштування); `{ pages?: [{ slug, locale }], theme?: boolean, settings?: boolean }` публікує лише вибрані сторінки й/або тему й налаштування (`false` лишає живі), решту переносить із живої версії. 400: невалідна чи невідома сторінка, неправильна форма (`Invalid settings` для не-булевого `settings`), `pages: []` з `theme: false` і `settings: false` (`Nothing to publish`) |
| `POST /api/stores/:id/publish/:versionId/rollback` | сесія, власник | Робить версію поточною; на вже поточну 409 `Version is already live` |
| `GET /api/stores/:id/publish/:versionId/diff` | сесія, власник | Що зміниться, якщо версія стане поточною: `{ from, to, pages: [{ slug, locale, change }], theme, settings }` (`theme` і `settings`: `same` / `changed`) |
| `GET /api/stores/:id/history` | сесія, власник | Журнал магазину і поточна версія |
| `POST /api/stores/:id/migrate` | сесія, власник | Задача переведення `{ tier }`; 202 |
| `POST /api/stores/:id/subdomain` | сесія, власник | Задача зміни піддомену `{ subdomain }`; старий хост перестає працювати одразу; 202 |
| `POST /api/provision` | сесія | Задача створення `{ name, subdomain, templateId, tier?, shopEnabled?, catalogId?, catalogIds? }`; 202. `shopEnabled` за замовчуванням дорівнює `supportsShop` шаблону. Непорожній `catalogId` і `tier` поза `shared` дозволені лише для магазину, інакше 400 |
| `GET /api/jobs`, `GET /api/jobs/:id` | сесія | Задачі тенанта |
| `POST /api/jobs/:id/retry`, `POST /api/jobs/:id/rollback` | сесія | Повтор; відкат (лише `provision`) |
| `GET /api/runs` | сесія | Журнал тенанта |
| `GET /api/page-templates` | сесія | Категорії та стартові шаблони сторінок (`id`, `title`, `category`, `description`, `blocks`, необов'язковий `slug`). Шаблон `not-found` створює сторінку `/404`: після публікації вітрина показує її на невідомих адресах зі статусом 404; адресу вона не міняє, у sitemap її немає |
| `POST /api/stores/:id/pages/:slug/home` | сесія, власник | Робить сторінку головною в чернетці (`Store.homePageId` — id її першої ревізії); `slug`, блоки й історія не міняються, живою прив'язка стає після публікації (`PublishVersion.homeSlug`). Системна сторінка й `/404` дають 400. Вітрина віддає головну на `/` і далі на її власному `slug`; без чинної прив'язки головна — `home`, а якщо її немає, перша придатна сторінка. `GET …/pages` позначає сторінки `home` (чернетка) і `liveHome`; `POST …/publish` приймає `home: false`, щоб лишити живу прив'язку |
| `GET /api/templates` | сесія | Шаблони `{ id, name, serveType, supportsShop, previewUrl }` |
| `POST /api/templates` | роль `platform` | Новий порожній шаблон або `fromStoreId`: зберегти магазин як шаблон |
| `GET /api/catalogs` | сесія | Каталоги `{ catalogs: [{ id, name, productCount }] }` для вибору при створенні сайту, увімкненні магазину й імпорті категорій |
| `GET /api/stores/:id/products` | сесія, власник | `{ products, nextSku }`: усі товари магазину разом із прихованими |
| `POST /api/stores/:id/products` | сесія, власник | Власний товар `{ title, price, description?, imageUrl?, sku? }`; зайнятий `sku` 409 |
| `PATCH /api/stores/:id/products/:productId` | сесія, власник | `{ title?, description?, imageUrl?, hidden? }`, для власного ще `price`; порожнє чи платформене значення прив'язаного знову береться з платформи; невідомі поля 400 |
| `DELETE /api/stores/:id/products/:productId` | сесія, власник | Видалити (прибрати) будь-який товар магазину |
| `POST /api/stores/:id/products/:productId/unlink` | сесія, власник | Відв'язати від платформи (незворотно) |
| `GET/POST /api/stores/:id/products/platform` | сесія, власник | Платформені товари з позначкою `onSite`; додати `{ productIds }` |
| `POST /api/stores/:id/products/catalogs` | сесія, власник | Одноразовий імпорт каталогів `{ catalogIds }`; повертає додані товари |
| `GET/POST /api/stores/:id/products/import` | сесія, власник | Товари іншого сайту того самого тенанта (`?from=`); імпортувати `{ sourceStoreId, productIds }`. Чужий тенант 403 |
| `GET /api/stores/:id/orders` | сесія, власник | Замовлення магазину `{ orders }`, найновіші першими |
| `GET /api/stores/:id/forms` | сесія, власник | Заявки форм `{ items, total, forms: [{ formKey, formName, count }] }`; `?formKey=&status=&limit=&offset=` (`status`: NEW, READ, ARCHIVED, SPAM; `limit` до 200), найновіші першими. Нічого не позначає прочитаним |
| `GET/PATCH/DELETE /api/stores/:id/forms/:submissionId` | сесія, власник | GET відкриває заявку й позначає NEW як READ; PATCH `{ status }`; DELETE лише з `?confirm=true`, інакше 400 «Confirm that you want to delete this» |
| `DELETE /api/stores/:id/forms?formKey=&confirm=true` | сесія, власник | Усі заявки однієї форми, лише з підтвердженням |
| `GET /api/stores/:id/forms/export?formKey=` | сесія, власник | `.csv` (UTF-8 з BOM): `Received`, `Status` і поля форми; значення, що починаються з `=`, `+`, `-`, `@`, табуляції чи `\r`, отримують `'` на початку. Чужий тенант 403 на всі маршрути заявок |
| `POST /api/forms/:formId` | публічний, сайт за `Host` | Заявка форми з **опублікованої** сторінки сайту (невідома, чернеткова й чужа дають однаковий 404). JSON `{ values, _gotcha? }` дає 200 `{ ok, message, redirectTo? }` або 400 `{ issues: [{ path, message }] }`; нативна форма (`x-www-form-urlencoded`) дає 303 на `redirectTo` чи на `/<сторінка>#<id>-sent` або `#<id>-error`. Тіло до 32 КБ (413), не більше 5 заявок за 10 хвилин з одного IP і 200 на добу на форму (429 з `Retry-After`), `Sec-Fetch-Site` має бути `same-origin` (інакше `Origin` проти `Host`), 403. Заповнена пастка `_gotcha` дає звичайну відповідь і запис SPAM без вмісту |
| `POST /api/shop/orders` | публічний, сайт визначається за `Host` | `{ name, phone, lines: [{ productId, quantity }] }`, від 1 до 50 різних рядків, кількість 1–99; ціни й назви бере з сервера, поле `price` ігнорується. 201 `{ number, total, token }`; неправильні дані 400 з назвою поля, приховані чи чужі товари 400, сайт без магазину або невідомий хост 404 |
| `GET /api/blocks` | публічний | Метадані блоків: секції мають `previewUrl` на PNG у `/block-previews/`, решта блоків `iconUrl` на SVG у `/block-icons/` |
| `GET /api/stores/:id/media?query=` | сесія, власник | Файли бібліотеки сайту, найновіші першими, пошук за назвою: `{ assets: [{ id, url, originalFilename, mimeType, sizeBytes, width?, height?, alt?, createdDate }] }`. Шаблон не має бібліотеки: 403 |
| `POST /api/stores/:id/media` | сесія, власник | `{ filename, mimeType, sizeBytes }` → 201 `{ assetId, uploadUrl, method: 'PUT', headers, expiresAt }`; тип і розмір перевіряються ще тут (400 людським текстом), квиток діє 15 хв |
| `PUT /api/media/upload/:token` | лише підписаний токен | Приймає тіло рівно оголошеного розміру (читання з обмеженням, 413 для більшого, 410 для простроченого, 409 для вже використаного), 204. Сесії не вимагає: право дає підпис |
| `POST /api/stores/:id/media/:assetId/complete` | сесія, власник | Перевіряє тип за вмістом (магічні байти), розмір, читає ширину й висоту з заголовка; `READY` або 422 з причиною |
| `DELETE /api/stores/:id/media/:assetId` | сесія, власник | Прибирає файл і запис, 204. Якщо файл показує якась сторінка (чернетка чи жива версія), нічого не видаляє: 409 `{ error: 'This image is used on N pages. Delete it anyway?', usedIn: [{ slug, title, live }] }`; повторити з `?confirm=1`, щоб видалити попри це. Чужий сайт того ж тенанта дає 404, чужий тенант 403 без жодних відомостей про сторінки |
| `GET /media/<tenant>/…/<файл>` | публічний | Файл готового запису; `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox; default-src 'none'; frame-ancestors 'none'`. Будь-який інший ключ (у тому числі з `..`) дає 404 |
| `GET /api/blocks/products?collectionId=` | публічний | Товари колекції для канвасу редактора |
| `POST /api/preview-links` | сесія; `blocks` лише `platform` | `scope: 'preview'` → `{ url: '/_preview/:storeId/:slug?pt=' }` (чернетка); `scope: 'blocks'` → `/_blocks?pt=`. Токен на 5 хв, привʼязаний до scope, магазину й slug; права для `preview` (власник магазину чи `platform`; чужий 403, невідомий 404, без `storeId` чи `slug` 400); сторінку на існування посилання не перевіряє |
| `POST /api/agent/generate` | сесія, власник | `{ storeId, slug, prompt }`: агент пише лише чернетку (`agent_generated`); невдача або вичерпаний бюджет часу 422; CLI (`USE_CLAUDE_CLI=1`) не знайдено, не авторизовано, не знає прапорця чи вичерпано ліміт підписки 503 з причиною; клієнт відʼєднався 499 без запису |
| `POST /api/agent/sites` | сесія | `{ prompt }` (до 4000 символів): модель складає план сайту (назва, піддомен, шаблон, сторінки; кольори застосовує крок `apply_theme`, SEO крок `apply_settings`) або питає уточнення; **нічого не створює**. 200 `{ runId, status: 'planned', plan }` чи 200 `{ status: 'clarify', message }`; невалідний план після повторів 422 з `issues`, піддомен зайнятий (після одного повтору) 409, понад 3 активні запуски тенанта 429, CLI недоступний 503, клієнт відʼєднався 499. Власник це тенант сесії; публікації немає |
| `POST /api/agent/sites/:runId/start` | сесія, власник | Після підтвердження плану: у тому ж процесі створює сайт наявною задачею розгортання, потім чернетку на кожну сторінку; 202 зі станом. Повторний старт, скасований чи завершений запуск 409, чужий 404 |
| `GET /api/agent/sites/:runId` | сесія, власник | `{ status: planned/running/done/failed/cancelled, steps, plan, storeId?, pages: [{ slug, title, status: pending/running/draft/failed/skipped, error? }], warnings }`; кроки `plan`, `create_site`, `apply_theme`, `apply_settings`, `generate_page:<slug>`, `validate`; попередження: `Colour <key> ignored: <reason>`, `Low contrast: <pair> <ratio>:1`, `SEO settings ignored: <reason>`. Сторінка без чернетки агента (навіть `home`) це `failed` у `pages` і в `warnings`, а запуск усе одно `done`. План, не запущений за 30 хвилин, стає `cancelled`. Чужий тенант 404. Реєстр запусків у памʼяті процесу: після перезапуску запуски зникають, сайт і чернетки лишаються |
| `POST /api/agent/sites/:runId/cancel` | сесія, власник | Зупиняє після поточного кроку (дочірній процес CLI убито), створене лишається чернетками; запланований запуск одразу `cancelled`; 202 зі станом запуску, чужий 404 |

CORS (`src/proxy.ts`) лише для `/api/*`: `Access-Control-Allow-Origin` дорівнює origin запиту, лише якщо той точно є в `META4_ORIGIN`; без `*` і без credentials. Preflight з іншого origin дає 403; дозволені методи `GET, POST, PUT, PATCH, DELETE, OPTIONS`.

## 6. Публічний сайт і превʼю

- **Маршрутизація.** `src/proxy.ts` (у Next 16 middleware зветься proxy і мусить лежати в `src/`) нормалізує `Host` (нижній регістр, без порту й кінцевої крапки, лише коректні мітки) і переписує запит на `/sites/<host>/<path>`. Сторінка `sites/[host]/[[...slug]]` резолвить магазин і віддає опубліковану сторінку; slug лише з одного сегмента, інакше 404. Невідомий хост і прямий запит до `/sites/...` дають 404.
- **Сторінка 404.** `sites/[host]/not-found.tsx` на невідомих адресах (зокрема `/404`) віддає зі статусом 404 опубліковану сторінку сайту зі slug `404`, а без неї коротку стандартну відповідь. Сайт визначається за заголовком `Host`, бо межа `not-found` не отримує параметрів. У `sitemap.xml` цієї сторінки немає. Next вкладає `not-found` у payload кожної сторінки сайту (на екрані його немає), тож великих блоків на `/404` краще не класти.
- **Форми й заявки.** Блок `Form` це контейнер зі слотом; на сайті це `<form method="post" action="/api/forms/<id>">` (адреса не є пропсом), у редакторі звичайний блок. Схему (поля, типи, `required`, варіанти, межі) сервер збирає з опублікованої сторінки (`formSpecsOf` у `data/src/forms.ts`), тож запит не може додати поле. Значення зберігаються як текст і ніколи не вставляються як HTML. Правила дерева: кнопка `submit` лише в `Form`, рівно одна, від 1 до 20 полів з унікальними `name`, не більше 5 форм на сторінці, без вкладених форм, без `List`, `ProductList`, `Cart`, `Iframe` усередині; `redirectTo` це сторінка сайту, і `saveDraft` відхиляє неіснуючу. Метадані: referrer без query й fragment та `userAgent` до 200 символів, IP не зберігається. Заявки зберігаються 12 місяців (`FORM_RETENTION_DAYS`), потім стираються при записі й читанні списку; видалення форми зі сторінки їх не стирає, видалення сайту стирає. Значення в логи й тексти помилок не потрапляють. Ліміти частоти живуть у пам'яті процесу (`lib/rate-limit.ts`): у продукті це спільне сховище. Без скриптів відповідь показує `:target`, зі скриптами острівець `FormEnhancer`. Сайт ставить `Referrer-Policy: no-referrer`, тому браузер шле `Origin: null`, і довіряємо `Sec-Fetch-Site`.
- **Магазин.** Магазин (`shopEnabled`) має системні сторінки з власними маршрутами: `/products` (усі видимі товари), `/products/<id>` (товар; прихований або чужий дає 404), `/cart` (кошик у браузері), `/checkout` (форма «ім'я і телефон», відправка на `POST /api/shop/orders`) і `/order/<token>` (замовлення за секретним токеном, без імені й телефону покупця, `noindex`). На сайті без магазину всі вони дають 404. `/cart`, `/checkout` і `/order/…` завжди `Cache-Control: no-store` (proxy), решта сторінок бере політику сайту (`cacheControlOf`). Блок `ProductList`, сторінка товару, кошик і замовлення беруть товари зі `StoreProduct` сайту. Same-origin `POST /api/shop/orders` проходить proxy.
- **Сторінка товару.** Сторінка `product` збирається з примітивів (`productPage()` у `data/src/shop-pages.ts`): Grid у дві колонки з `ProductGallery` і Stack із Text `product.name`, `product.price`, `product.compareAtPrice`, `product.stockStatus`, `product.description`, числовим полем кількості та кнопкою «Add to cart» (`quantityFrom` указує на це поле). `saveDraft` кидає `ValidationError`, якщо на сторінці немає кнопки чи картинки з дією `addToCart`. Поточний товар передається блокам через `buildPuckConfig({ product })` (`ProductContext`): сторінки рендерить сервер, де React context недоступний. Редактор у meta4 має в шапці «Preview product» (товари сайту, без них демо-товар). Товари мають необов'язкові `compareAtPrice`, `images` і `stock` (`0` означає «немає»: замовлення відхиляється).
- **Системні сторінки.** Це звичайні сторінки зі slug `products`, `product`, `cart`, `checkout`, `order` і `system: true` у списку: блоки, SEO, публікація й історія працюють, а видалити сторінку (`ValidationError`), змінити її slug чи прибрати робочий блок (`Cart` або кнопку з дією `addToCart`) не можна. `[[...slug]]` ці slug не віддає. Поки сторінка не опублікована, маршрут показує шапку й підвал сайту та робочий блок. Увімкнення магазину також один раз додає `/delivery`, `/contact`, `/terms`, `/privacy` і `/returns`; їх можна видалити, і вони не відновлюються. Назви сторінок магазину (`Products`, `Cart`, `Delivery & payment`…) не містять назви сайту: вітрина додає її в `<title>` (`<назва сторінки> | <назва сайту>`); згенеровані раніше префікси `<назва> — ` прибирає `normalize()`, власні назви не чіпає.
- **Спільні header і footer.** Шапка й підвал сайту це Stack із примітивів (`siteHeader`, `siteFooter` у `data/src/layout.ts`: назва-посилання, `nav` із посиланнями, рядок дрібного тексту). Їх відрізняє зарезервований `id` (`LAYOUT_PARTS` у `block-schema/src/layout-parts.ts`): `site-header` і `site-footer`; `validateTree` приймає такий `id` лише на верхньому рівні й лише на Stack із `as: header` чи `footer`. Вони зберігаються один раз у `store.layout`, а не в блоках сторінок. `DataStore` додає їх навколо блоків під час читання чернетки, ревізії чи опублікованої сторінки (`composePage`), а під час збереження знімає (`bodyOf`), тож редактор і вітрина отримують звичайні `Puck Data`. Зміна шапки чи підвалу на будь-якій сторінці діє на всі; прибрати їх збереженням не можна (`resolvePermissions` Stack забороняє «Delete» і «Duplicate» для зарезервованих `id`). Агент замінює наявні лише з головної під час створення сайту (`saveDraft(…, { setsLayout: true })`). Публікація фіксує `layout` у знімку версії; автопублікація сторінок магазину живий `layout` не чіпає. Сторінка ховає їх у себе прапорцями `hideHeader` і `hideFooter` (у `root.props`, за замовчуванням `false`): прихований блок не рендериться (`visibleContent`). У редакторі це перемикачі «Show header» / «Show footer» у налаштуваннях сторінки й кнопка-око в панелі Layers; на полотні блоки мають мітку «Global». Старі файли стану переводить `normalize()` (беруться header і footer головної); у шаблона частини може не бути.
- `robots.txt` і `sitemap.xml` на магазин (`sites/[host]/…`); sitemap містить опубліковані сторінки, а в магазину ще `/products` і `/products/<id>` видимих товарів (кошика, оформлення й замовлень у ньому немає).
- Публічна сторінка бере тему зі знімка версії; тема проходить санітайзер (`theme.ts` у `@msf/block-schema`: ключі `--[a-z0-9-]+`, значення hex/rgb/hsl/довжини/шрифти; ті самі правила значень (`isSafeThemeValue` у `@msf/block-schema`) перевіряє `PATCH { theme }`) і стає CSS-змінними.
- **Кольори теми.** Блоки читають чотири ключі теми: `primary`, `secondary`, `text`, `bg` (CSS `--color-primary|secondary|text|bg`); значення за замовчуванням у `packages/blocks/src/tokens.css` (`#0b5fff`, `#ce8509`, `#1a1a1a`, `#ffffff`). `themeStyle` додає до змінних теми `--color-on-primary` і `--color-on-secondary`: колір тексту на тлі primary/secondary, `#ffffff` або `#111111`, з більшим контрастом WCAG (`color.ts` у `@msf/block-schema`; без кольору в темі береться значення за замовчуванням, нерозбірливе значення дає on-колір дефолту). Похідні стани (`-hover` 88% і `-pressed` 78% з чорним, `-disabled` 60% з фоном, `-focus` 40% прозорості для primary й secondary, `--color-muted`) це `color-mix()` у `tokens.css`. Вони оголошені і на `:root`, і на класі `.theme-root`, який `renderPage` ставить на `<main>`: кастомна властивість із `var()` обчислюється там, де оголошена, тож похідні лише на `:root` не бачили б перевизначення теми, виставленого inline на `<main>`. Базові кольори оголошені лише на `:root`. `<main>` має `background: var(--color-bg)` і `color: var(--color-text)`.
- **SEO за замовчуванням.** `buildMetadata` (`lib/seo.ts`) складає `<title>` і description для публічної сторінки (налаштування зі знімка опублікованої версії, старий знімок без `settings` читається як дефолт) і для `/_preview` (налаштування чернетки). Назва сторінки це `root.props.title`, якщо не порожня, інакше назва магазину. Непорожній `seo.titleTemplate` підставляє її замість `%page_title%` (шаблон без маркера береться як є); порожній дає `<назва сторінки> | <назва магазину>`, а для сторінки без назви лише назву магазину. Description: `root.props.description`, інакше `seo.description`, інакше немає. Рядки ідуть як є (Next екранує).
- **Editor (native, no iframe).** The same `@msf/blocks` config runs in the `storefront-cms` Meta4 remote without an iframe: as the low-code block `page-editor` and on the remote's route `/storefront/stores/:storeId/edit/:slug`. The editor reads the draft and the draft theme through the remote's storefront client and saves with `PUT …/pages/:slug`. The page preview block `page-preview` renders the draft, or the published version from `GET /api/stores/:storeId/pages/:slug/published`, with the site's renderer (`Render` from `@puckeditor/core/rsc`) in the same isolated canvas. Facts:
  - Shell: `PuckEditorShell` (`@msf/editor`) renders `<Puck iframe={{ enabled: false }}>` with its own layout (`ShellLayout`): a canvas toolbar (the host's page switcher, “Add”, zoom, undo and redo, devices), a 48px left rail (Add, the host's panels, Layers) whose panel is closed until picked, an inspector that can be hidden, and the canvas in a browser-like frame with the page's path. A host that has the page actions itself passes `controller` instead of the top action bar, and `onAdd` to take over the toolbar's “Add” (the rail still adds blocks). The canvas width comes from `ui.viewports.current.width`; the remote uses the existing storefront client with the session token; no `postMessage`.
  - Breakpoints are container queries: `BREAKPOINTS` in `@msf/block-schema` (container `msf`, tablet 1024, mobile 640) feeds `styleOf` atoms, the module CSS and the `customCss` emitter (`@tablet` and `@mobile` become `@container msf (max-width: ...)`); `themedPage` sets `container-type: inline-size` and `container-name: msf` on the page wrapper. The public site and the canvas use the same wrapper. No `@media` is left in `@msf/blocks`.
  - Host isolation: `canvas.css` states the layout of Puck's root zone itself (`align-items: stretch`), because low-code styles every `[class*="DropZone--isRootZone"]` on the page; `canvas-reset.css` is an unlayered `@scope (.msf-canvas)` rule with `all: revert-layer` and a tag list repeated four times for (0,0,4) specificity; host selectors with specificity of (0,1,0) or more, and `!important`, are not neutralised. The block tokens are declared on `.msf-canvas, .theme-root`, not on `:root`.
  - Packages: `@msf/block-schema`, `@msf/blocks` and `@msf/editor` import no `next/*`, `@msf/data`, `@meta4/*` or `@mui/*` (guarded by `no-host-imports.test.ts`); `@puckeditor/core` is pinned to exactly 0.23.0 in the storefront, `@msf/blocks` and `@msf/editor`, the same as Meta4. Both apps depend only downwards on the packages; the theme, colours and `formatIssues` are in `@msf/block-schema`, `BLOCK_PREVIEWS` is in `@msf/blocks`, and a test fails if a package imports from an app.
  - Measurements and the open real-shell checks: [ADR 0010](decisions/0010-native-editor-vs-iframe.md).
- **Editor side panel.** The rail has Add (`<Puck.Components />`, with the categories Basic, Form Inputs, Layout, Sections and ShopBlocks) and Layers. Sections (`SECTION_TYPES`) are Puck components in the `sections` category of `buildPuckConfig`: adaptive trees of primitives, whose drawer cards show `/block-previews/<Type>.png` (`BLOCK_PREVIEWS` in `@msf/blocks`, captured at 1200 px so the desktop layout shows); every other block has an icon `/block-icons/<Type>.svg` (`BLOCK_ICONS`) and no screenshot. Layers lists the page's blocks, with the site's header and footer as “Global” rows.
- HTML містить контент без JS: `renderPage` (`lib/render-page.tsx`) рендерить Puck `Data` через `Render` з `@puckeditor/core/rsc`.
- **Service routes** (folders `%5Fpreview`, `%5Fblocks`, because `_` makes an App Router folder private):

  | Маршрут | Доступ | Що показує |
  | --- | --- | --- |
  | `/_preview/:storeId/:slug?pt=` | preview-токен саме цього магазину й slug | Чернетка з темою й SEO-налаштуваннями чернетки |
  | `/_blocks`, `/_blocks/:type?variant=&pt=` | blocks-токен (лише роль `platform`) | Каталог блоків і приклади, з яких зроблено PNG-превʼю |

  Для них `Content-Security-Policy: frame-ancestors <META4_ORIGIN>`, `X-Robots-Tag: noindex`, `Cache-Control: no-store`; без дійсного токена `/_preview` і `/_blocks` дають 403 ще в proxy. Токен підписаний з audience і claim `scope` (`preview`, `blocks`): токен одного scope інші маршрути відхиляють; preview-токен без claim `scope` (видані раніше) приймає лише `/_preview`. Для решти `frame-ancestors 'none'`. Усі відповіді мають `X-Content-Type-Options: nosniff` і `Referrer-Policy: no-referrer` (токени превʼю йдуть у query).
- `frame-ancestors` і CORS ставляться в proxy на кожен запит, бо `headers()` у `next.config.ts` обчислюються під час білда, а `META4_ORIGIN` це конфіг runtime.
- Превʼю збігається з публічною сторінкою лише одразу після публікації: `/_preview` бере живу тему магазину, публічна сторінка тему знімка.
- **Медіа.** Інтерфейс `MediaStorage` у `@msf/data` (`media.ts`), драйвер `local` у `media-local.ts` (GCS пізніше без зміни коду блоків). Записи лежать у `<MEDIA_DIR>/assets.json`, файли в `<MEDIA_DIR>/<tenant>/websites/<сайт>/<id>.<ext>` або `…/library/…`. `MEDIA_DIR` без значення під `next dev` це `.data/media`, інакше тека в tmp; `MEDIA_SIGNING_SECRET` (від 16 символів) обовʼязковий у production, поза ним є секрет розробки. Тип визначає `sniffImage` за заголовком файлу (JPEG, PNG, WebP, AVIF; SVG не приймається), розмір обмежено 5 МБ, піксельного ліміту немає. Схема блоків приймає `Image.src` і `backgroundImage` лише у формі `/media/<tenant>/…`, вбудованого `/block-assets/<назва>` або `https://<хост зі списку MEDIA_HOSTS>/media/…` (`MediaUrl`, `isMediaUrl`). Збереження чернетки (`saveDraft`) додатково відхиляє картинку чужого тенанта чи іншого сайту того самого тенанта (`foreignMediaIssues`), бо схема не знає, чия це сторінка. Для `Image` необовʼязковий `mediaId`: вітрина збирає `width`, `height` і `alt` готових файлів свого сайту (`lib/media-map.ts`; чужий тенант, чужий сайт, не готовий файл ігноруються) і блок ставить їх у `<img>`. Вікно вибору в редакторі це `MediaPicker`, дані йому дає `mediaApi` з контексту `buildPuckConfig`. Видалення файла, який показує сторінка, потребує підтвердження (`usedIn` у 409, `usesMedia` у `block-schema/src/media-owner.ts`); у вікні «Media» це запитання з переліком сторінок і кнопками «Delete anyway» та «Keep image»; хост передає `mediaApi.remove(id, confirmed)`. Якщо редактор живе на іншому origin (Meta4), хост додає `mediaBase` (origin вітрини) до `buildPuckConfig` і `MediaApi.previewUrl`, щоб полотно й мініатюри брали `/media/…` з вітрини; у даних адреси лишаються відносними (`withMediaBase`). Файл вантажиться на адресу з квитка без токена користувача, лише на origin вітрини.

## 7. Адмінка: low-code сторінки Meta4

Екрани адмінки це low-code сторінки (page JSON для `apps/lowcode`) у `apps/storefront-cms/lowcode` репозиторію `fest/meta4`; докладно в `apps/storefront-cms/lowcode/README.md` там же. Маршрути відносні до `/:lng/app/:application/:uiApplication/`, тож відкриваються під будь-яким застосунком.

| Маршрут | Вміст |
| --- | --- |
| `storefront` | Розділ «Вітрина», вкладки в `?tab=`: «Сайти» (`stores`, за замовчуванням: версії, режим хостингу; значок `Shop` на картці магазину; створення з шаблону за вкладками «All» / «With shop» / «Without shop» з перемикачем «Enable online shop» (увімкнений для шаблонів зі значком `Shop`, тоді ж обираються стартовий каталог або «Start empty» і пул), публікація, переведення, видалення), «Завдання» (`jobs`: журнал тенанта з `GET /api/runs`, повтор, відкат, опитування щосекунди, поки щось виконується); пошук і кнопки-іконки сортування та фільтра стоять праворуч у рядку вкладок і діють на обох вкладках (на «Завдання»: пошук за сайтом, сортування за датою, фільтр за статусом) |
| `storefront/:storeId` | Шапка сайту («Відкрити сайт», «Переглянути чернетку», «Опублікувати») і вкладки в `?tab=`: «Основна інформація» (`info`, за замовчуванням: перейменування, піддомен через задачу, переведення між рівнями, для сайту без магазину «Enable store features»: вікно з переліком того, що додасться, вибором стартового каталогу й пулу), «Сторінки» (`pages`: статуси й версії, додати через вікно «Add Page» (категорії й шаблони або порожня сторінка; те саме вікно відкриває редактор), видалити, зберегти як шаблон, «Відновити сторінку» для видаленої, але ще живої сторінки, модальне вікно історії ревізій з «Опублікувати цю сторінку»; у магазину список поділено: «Pages» має головну й додані вручну, а «Shop pages» спершу системні сторінки з бейджем `System` без «Видалити», далі `/delivery`, `/contact`, `/terms`, `/privacy`, `/returns`; після вимкнення магазину системні рядки мають бейдж `Disabled`, `/delivery` бейдж `Shop off`), «Products» (тулбар із пошуком, сортуванням, фільтром і «Add products» з чотирма вкладками; чіпи активних фільтрів; товари з редагуванням, клонуванням, видимістю й видаленням), «Orders», «Історія» (`history`: журнал сайту з кроками, поточна версія, «Версії» з «Відкотити до цієї версії»), «Налаштування» (`settings`: ліва піднавігація й картки «Брендинг» (чотири кольори теми, готові схеми, живий перегляд, стани кнопок, контраст; досі шле плаский `PATCH { theme, merge: true }`, який сервер відхиляє, доки екран не переведено на згруповану тему за [планом адмінки](superpowers/plans/2026-12-14-site-admin-v2.md), задача 3) , «SEO» (шаблон заголовка й мета-опис; `PATCH { settings: { seo } }`) і «Shop» (увімкнути чи вимкнути магазин); інші розділи дизайну ще не збудовані); у «Сторінках» дія «SEO сторінки» (заголовок і опис чернетки, `PUT …/pages/:slug`); «Опублікувати» в шапці відкриває діалог «Що опублікувати?» («Усі» або вибрані сторінки й пункт «Налаштування», що керує опціями `theme` і `settings` разом) |
| `storefront/:storeId/edit/:slug` | Editor: low-code breadcrumbs, “Add page”, “Preview”, “Save” and “Publish” over the remote block `page-editor` (`storeId`, `slug`, `user`, `command`; events `onState`, `onAddPage`). Both “Add page” and the editor toolbar's “Add” open the “Add Page” modal and ask about unsaved changes first |
| `storefront/:storeId/preview/:slug` | Page preview: the remote block `page-preview` (`storeId`, `slug`, `user`, `mode` draft or live, `deviceWidth` 390 / 768 / 1280, `refreshKey`), with the mode, width and page switches and Refresh as low-code controls. "Open in a new tab" still asks `POST /api/preview-links` for a draft link or opens the public site |

- **Add Page.** Одне вікно на вкладці «Сторінки» і в редакторі (`src/add-page.ts`): «Blank Page» і категорії зліва, шаблони з міні-прев'ю справа (`GET /api/page-templates`). Вибір створює сторінку (`POST …/pages`) і відкриває її в редакторі, де вікно «Page name and address» пропонує змінити назву й `slug` (`PATCH …/pages/:slug`); для `/404` його немає.
- **Налаштування сторінки.** Коли в редакторі не вибрано блок, правий інспектор показує налаштування сторінки: «Page Title», «Slug», «Show header»/«Show footer», «SEO Title» (`root.props.seoTitle`), «Meta Description» (`root.props.description`) і «Effective values» (назва сайту й шаблон з налаштувань SEO підставляються так само, як на вітрині). `<title>` вітрини береться з `seoTitle`, інакше з `title`, інакше з назви сайту (через шаблон), опис з `description`, інакше з опису сайту. «Save» і «Publish» зберігають поля разом із блоками, а змінений `slug` перейменовує сторінку (`PATCH`) і відкриває її за новою адресою; системна, `home`, `/404` і опублікована сторінки адреси не міняють.
- Режим хостингу на картці й у рядку «Розміщення» вкладки інформації це бейдж `Server · Shared` (`dynamic-shared`), `Server · Dedicated` (`dynamic-dedicated`) або `Static` (`static-edge`); під час переведення замість нього «Переведення: <рівень>». У статичного сайту немає кнопки переведення. Вкладки каталогу блоків на low-code сторінках немає.
- Користувач розробки (`user-a`, `user-b` за замовчуванням, `admin-platform`) задається параметром `?user=`, і кожне посилання між сторінками його несе. Сторінки беруть токен через `POST /api/dev-token` і при 401 беруть новий один раз.
- Адреса storefront це `STOREFRONT_URL` у js-файлі `constants` кожної сторінки (`http://localhost:3100`).
- The editor and preview blocks need `storefront-cms` built with `MSF_SPIKE_DIR`; they take the dev user from `?user=` and fetch dev tokens, which work only with the storefront under `next dev`.
- Збірка й встановлення: сторінки збираються скриптами skill `lowcode-page-json` і копіюються в `fest/meta4/apps/shell/config/page-overrides/storefront/` (тека git-ignored, змін у `fest/meta4` не комітимо).
- Remote `storefront-cms` (React, `nx serve storefront-cms`, port 4209, route `/:lng/storefront/*`) provides the two low-code blocks above; of its own screens, only the block catalog and the agent page are not yet on low-code pages. A change of a block's inputs (`remote.descriptor.ts`) needs the dev server restarted.

## 8. Локальний запуск і тести

Команди, порти, змінні середовища, seed і тести: [operations/local-dev.md](operations/local-dev.md).

## 9. Цільова архітектура (не збудовано)

Це ціль, а не поточний стан: у PoC з неї збудовано лише те, що описують §1–7. Що лишилося, в [roadmap.md](roadmap.md#2-не-збудовано-і-наступні-кроки).

### Дві площини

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
  end
  member([Член тенанта]) --> shell
  buyer([Покупець]) --> edge --> sf
  cms --> orch & agent
  orch --> hasura & dns
  cms --> hasura
  agent --> hasura
  pub --> hasura
  sf --> hasura & media
```

- **Площина керування**: лише автентифіковані члени тенанта.
- **Площина доставки**: публічна, читає лише опубліковані дані свого магазину.
- Сторінки редагуються як чернетки; публікація створює незмінний знімок; сайт читає знімок.
- Задачі асинхронні, зі станом у базі й транзакціями; той самий механізм обслуговує генерацію агентом ([ADR 0003](decisions/0003-agent-page-generation.md)).
- Cached: content pages, categories, product pages. Dynamic: cart, checkout and profile; prices are rendered on the server into the cached HTML, so search engines see them and nothing flickers; stock and the add-to-cart button are a client island, and checkout re-checks the price without the cache. A change to what is in the HTML (price, name, image, collection membership) invalidates the cache on an event; a stock change invalidates nothing. Neither the island nor the event is built; see [the roadmap](roadmap.md#2-не-збудовано-і-наступні-кроки).
- Пули й статичний експорт: [ADR 0004](decisions/0004-deployment-tiers.md), [ADR 0005](decisions/0005-serve-type-and-profiles.md).

### Модель даних: Hasura

Цільова схема описана компонентом даних Meta4 `storefront` за конвенціями Hasura (`fcp_id`, `tenant_id`, `audit_*`, ключі `<ціль>_fcp_id`, статуси й журнал як у provisioning meta4dev): 14 записів, головний `Website`. Опис і мапінг PoC → схема: [data-model.md](data-model.md); машинна версія: [schema/storefront.data-component.json](schema/storefront.data-component.json); рішення: [ADR 0006](decisions/0006-data-model-meta4-conventions.md). Інтерфейс `DataStore` ([§2](#2-модель-даних)) це контракт, який має реалізувати Hasura. Товари, ціни й замовлення живуть в OMS: `Website` посилається на канал продажу OMS.

## 10. Рішення

| ADR | Рішення |
| --- | --- |
| [0001 editor](decisions/0001-site-editor.md) | Puck with the blocks on Base UI and CSS Modules; its iframe embedding is superseded by 0010 |
| [0002 сховище](decisions/0002-content-store.md) | Hasura/Postgres замість Strapi |
| [0003 агент](decisions/0003-agent-page-generation.md) | Агент збирає сторінку лише з наявних блоків, публікує людина |
| [0004 розміщення](decisions/0004-deployment-tiers.md) | Спільний і виділені пули з одного образа, рівень у даних магазину |
| [0005 тип обслуговування](decisions/0005-serve-type-and-profiles.md) | `serveType` з шаблону, похідний профіль, кеш за профілем |
| [0006 модель даних](decisions/0006-data-model-meta4-conventions.md) | Цільова схема як компонент даних Meta4 `storefront`: `Website`, ревізії й версії як артефакти й маніфести, журнал як provisioning |
| [0008 агент і публікація](decisions/0008-agent-publishes-after-confirmation.md) | Агент не публікує сам: пропонує, публікує клік користувача |
| [0007 вибіркова публікація і відкат](decisions/0007-selective-publish-and-rollback.md) | Версія це повний знімок; невибрані сторінки переносяться з живої версії; відкат цілого сайту це вказівник, однієї сторінки це відновлення плюс публікація; перевірки посилань немає |
| [0011 site layout and editor chrome](decisions/0011-site-layout-and-editor-chrome.md) | One header and footer per site; the editor's page actions are low-code blocks, the canvas toolbar stays in the remote |
| [0010 native editor vs iframe](decisions/0010-native-editor-vs-iframe.md) | Draft, proposed: Puck in the Meta4 remote without an iframe; the iframe editor is removed from the code, the real-shell checks are open. Related PoC: [a low-code page rendered on the server](superpowers/specs/2026-12-10-lowcode-ssr-poc.md) |

## 11. Що де живе

| Що | Де |
| --- | --- |
| Код PoC | `poc/`, гілка `shop-poc` |
| Low-code сторінки й remote `storefront-cms` | `fest/meta4`, локальна гілка `spike/native-editor-variant-d` |
| Робочі нотатки | `.superpowers/sdd/` (git-ignored, може зникнути) і `approuches.md` (нотатки про підходи до розміщення) |
